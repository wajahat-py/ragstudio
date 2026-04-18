"""
Public widget endpoints — no authentication required.

These endpoints are called by the embeddable chatbot widget that customers
paste into their own websites.  Every response includes permissive CORS
headers so any origin can reach the API.

Endpoint map
────────────
GET  /api/widget/<token>/          returns project name (for the widget header)
POST /api/widget/<token>/chat/     streaming chat  (SSE, stateless)
GET  /widget.js                    the embeddable widget script
"""

from __future__ import annotations

import json
import logging
import os
import textwrap

from django.core.cache import cache
from django.http import HttpResponse, StreamingHttpResponse
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator

from .models import Project
from .services import rag_service

logger = logging.getLogger(__name__)

# ── Widget rate limiting ──────────────────────────────────────────────────────
_WIDGET_RATE_LIMIT = 20      # max requests per token+IP per window
_WIDGET_RATE_WINDOW = 60     # 1 minute


def _widget_rate_limited(token: str, request) -> bool:
    """Return True if this token+IP combination has exceeded the rate limit."""
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR', '')
    ip = forwarded.split(',')[0].strip() if forwarded else request.META.get('REMOTE_ADDR', 'unknown')
    cache_key = f'widget_rl:{token}:{ip}'
    count = cache.get(cache_key, 0)
    if count >= _WIDGET_RATE_LIMIT:
        return True
    cache.set(cache_key, count + 1, timeout=_WIDGET_RATE_WINDOW)
    return False


# ── CORS helper ───────────────────────────────────────────────────────────────

def _cors(response: HttpResponse) -> HttpResponse:
    """Attach permissive CORS headers so any website can call these endpoints."""
    response['Access-Control-Allow-Origin'] = '*'
    response['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
    response['Access-Control-Allow-Headers'] = 'Content-Type'
    response['Access-Control-Max-Age'] = '86400'
    return response


@method_decorator(csrf_exempt, name='dispatch')
class WidgetCORSMixin(View):
    """
    Base view that:
    • exempts CSRF (cross-origin widget requests have no CSRF cookie)
    • handles OPTIONS pre-flight
    • attaches CORS headers to every response
    """

    def dispatch(self, request, *args, **kwargs):
        if request.method == 'OPTIONS':
            return _cors(HttpResponse())
        response = super().dispatch(request, *args, **kwargs)
        return _cors(response)


# ── GET /api/widget/<token>/ ──────────────────────────────────────────────────

class WidgetInfoView(WidgetCORSMixin):
    """Return public project metadata for the widget header."""

    def get(self, request, token):
        try:
            project = Project.objects.only('name', 'description').get(public_token=token)
        except Project.DoesNotExist:
            return HttpResponse(
                json.dumps({'detail': 'Not found.'}),
                content_type='application/json',
                status=404,
            )

        payload = {'name': project.name, 'description': project.description}
        return HttpResponse(json.dumps(payload), content_type='application/json')


# ── POST /api/widget/<token>/chat/ ────────────────────────────────────────────

class WidgetChatView(WidgetCORSMixin):
    """
    Stateless streaming chat for the embedded widget.

    Request body (JSON):
        {
            "message": "...",
            "history": [
                {"role": "user",      "content": "..."},
                {"role": "assistant", "content": "..."}
            ]
        }

    Returns: text/event-stream (SSE) — same format as the authenticated ChatView.
    """

    def post(self, request, token):
        if _widget_rate_limited(str(token), request):
            return HttpResponse(
                json.dumps({'detail': 'Too many requests. Please wait a moment.'}),
                content_type='application/json',
                status=429,
            )

        try:
            project = Project.objects.get(public_token=token)
        except Project.DoesNotExist:
            return HttpResponse(
                json.dumps({'detail': 'Not found.'}),
                content_type='application/json',
                status=404,
            )

        try:
            body = json.loads(request.body or '{}')
        except json.JSONDecodeError:
            return HttpResponse(
                json.dumps({'detail': 'Invalid JSON.'}),
                content_type='application/json',
                status=400,
            )

        message_text = (body.get('message') or '').strip()
        if not message_text:
            return HttpResponse(
                json.dumps({'detail': 'Message cannot be empty.'}),
                content_type='application/json',
                status=400,
            )
        if len(message_text) > 8000:
            return HttpResponse(
                json.dumps({'detail': 'Message is too long (max 8 000 characters).'}),
                content_type='application/json',
                status=400,
            )

        # History comes from the widget client (stateless — we trust it as-is)
        raw_history = body.get('history') or []
        history = [
            {'role': h['role'], 'content': h['content']}
            for h in raw_history
            if isinstance(h, dict)
            and h.get('role') in ('user', 'assistant')
            and isinstance(h.get('content'), str)
        ]

        project_config = {
            'system_prompt':         project.system_prompt,
            'model':                 project.model,
            'temperature':           project.temperature,
            'similarity_top_k':      project.similarity_top_k,
            'show_citations':        project.show_citations,
            'chunking_strategy':     project.chunking_strategy,
            'hybrid_search_enabled': project.hybrid_search_enabled,
            'reranker_enabled':      project.reranker_enabled,
            'use_hyde':              project.use_hyde,
            'use_multi_query':       project.use_multi_query,
        }

        def event_stream():
            try:
                for event in rag_service.query_project_stream(
                    project.id, message_text, history, project_config
                ):
                    if event['type'] == 'chunk':
                        yield f"data: {json.dumps({'type': 'chunk', 'content': event['content']})}\n\n"

                    elif event['type'] == 'done':
                        client_sources = (
                            event.get('sources', [])
                            if project_config.get('show_citations', True)
                            else []
                        )
                        yield f"data: {json.dumps({'type': 'done', 'sources': client_sources})}\n\n"

                    elif event['type'] == 'error':
                        yield f"data: {json.dumps(event)}\n\n"

            except Exception as exc:
                logger.exception("Error in widget event_stream for project %s", project.id)
                yield f"data: {json.dumps({'type': 'error', 'message': str(exc)})}\n\n"

        response = StreamingHttpResponse(event_stream(), content_type='text/event-stream')
        response['Cache-Control'] = 'no-cache'
        response['X-Accel-Buffering'] = 'no'
        response['Access-Control-Allow-Origin'] = '*'
        return response


# ── GET /widget.js ────────────────────────────────────────────────────────────

WIDGET_JS = r"""
/* RAG Chatbot Widget — embeddable in any HTML/React/Next.js site */
(function () {
  'use strict';

  var script = document.currentScript || (function () {
    var scripts = document.getElementsByTagName('script');
    return scripts[scripts.length - 1];
  }());

  var token = script.getAttribute('data-chatbot-token');
  if (!token) {
    console.warn('[ChatWidget] Missing data-chatbot-token on the <script> tag.');
    return;
  }

  /* Derive API base URL from the script src */
  var scriptSrc = script.src || '';
  var apiBase = scriptSrc.replace(/\/widget\.js(\?.*)?$/, '');

  /* Prevent double-init */
  if (window.__ragChatWidgetInit) return;
  window.__ragChatWidgetInit = true;

  /* ── State ──────────────────────────────────────────────────────────────── */
  var history = [];
  var isOpen = false;
  var isLoading = false;
  var welcomeMsgEl = null;

  /* ── Shadow-DOM host (fixed, bottom-right, high z-index) ────────────────── */
  var host = document.createElement('div');
  host.setAttribute('id', 'rag-chat-widget-host');
  host.style.cssText = [
    'position:fixed',
    'bottom:24px',
    'right:24px',
    'z-index:2147483647',
    'display:flex',
    'flex-direction:column',
    'align-items:flex-end',
    'pointer-events:none',
    'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
  ].join(';');
  document.body.appendChild(host);

  var shadow = host.attachShadow({ mode: 'open' });

  /* ── Scoped CSS (inside Shadow DOM — zero bleed to host page) ───────────── */
  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '*{box-sizing:border-box;margin:0;padding:0}',

    /* Toggle button */
    '.w-btn{pointer-events:all;width:56px;height:56px;border-radius:50%;background:#6366f1;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 20px rgba(99,102,241,.4);transition:transform .2s,box-shadow .2s;color:#fff;flex-shrink:0}',
    '.w-btn:hover{transform:scale(1.08);box-shadow:0 6px 24px rgba(99,102,241,.5)}',
    '.w-btn svg{width:24px;height:24px}',

    /* Chat panel */
    '.w-panel{pointer-events:none;display:flex;flex-direction:column;width:380px;max-width:calc(100vw - 48px);height:560px;max-height:calc(100vh - 100px);background:#fff;border-radius:16px;box-shadow:0 8px 48px rgba(0,0,0,.18);overflow:hidden;margin-bottom:12px;opacity:0;transform:translateY(16px) scale(.97);transition:opacity .22s ease,transform .22s ease}',
    '.w-panel.open{opacity:1;transform:translateY(0) scale(1);pointer-events:all}',

    /* Header */
    '.w-hdr{display:flex;align-items:center;gap:10px;padding:14px 16px;background:#6366f1;color:#fff;flex-shrink:0}',
    '.w-hdr-icon{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;flex-shrink:0}',
    '.w-hdr-icon svg{width:16px;height:16px}',
    '.w-hdr-info{flex:1;min-width:0}',
    '.w-hdr-name{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.w-hdr-status{font-size:11px;opacity:.8;display:flex;align-items:center;gap:4px}',
    '.w-dot{width:7px;height:7px;border-radius:50%;background:#4ade80}',
    '.w-close{background:none;border:none;color:rgba(255,255,255,.8);cursor:pointer;padding:4px;border-radius:6px;display:flex;align-items:center;justify-content:center;transition:background .15s}',
    '.w-close:hover{background:rgba(255,255,255,.15);color:#fff}',
    '.w-close svg{width:18px;height:18px}',

    /* Messages */
    '.w-msgs{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px;scroll-behavior:smooth}',
    '.w-msgs::-webkit-scrollbar{width:4px}',
    '.w-msgs::-webkit-scrollbar-track{background:transparent}',
    '.w-msgs::-webkit-scrollbar-thumb{background:#e2e8f0;border-radius:2px}',

    /* Welcome */
    '.w-welcome{display:flex;flex-direction:column;align-items:center;gap:8px;padding:24px 16px;text-align:center;color:#64748b}',
    '.w-welcome-icon{width:48px;height:48px;border-radius:50%;background:#eef2ff;display:flex;align-items:center;justify-content:center;color:#6366f1}',
    '.w-welcome-icon svg{width:24px;height:24px}',
    '.w-welcome-title{font-size:15px;font-weight:600;color:#1e293b}',
    '.w-welcome-sub{font-size:13px;color:#94a3b8;line-height:1.5}',

    /* Message rows */
    '.w-row{display:flex;gap:8px;align-items:flex-end}',
    '.w-row.user{flex-direction:row-reverse}',
    '.w-avatar{width:28px;height:28px;border-radius:50%;background:#e0e7ff;display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#6366f1}',
    '.w-avatar svg{width:14px;height:14px}',
    '.w-row.user .w-avatar{display:none}',
    '.w-bubble{max-width:78%;padding:9px 13px;border-radius:14px;font-size:13px;line-height:1.55;word-break:break-word}',
    '.w-row.assistant .w-bubble{background:#f1f5f9;color:#1e293b;border-bottom-left-radius:4px}',
    '.w-row.user .w-bubble{background:#6366f1;color:#fff;border-bottom-right-radius:4px}',

    /* Typing indicator */
    '.w-typing{display:flex;gap:4px;align-items:center;padding:9px 13px;background:#f1f5f9;border-radius:14px;border-bottom-left-radius:4px;width:fit-content}',
    '.w-dot2{width:7px;height:7px;border-radius:50%;background:#94a3b8;animation:wbounce 1.2s infinite}',
    '.w-dot2:nth-child(2){animation-delay:.2s}',
    '.w-dot2:nth-child(3){animation-delay:.4s}',
    '@keyframes wbounce{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-6px)}}',

    /* Input area */
    '.w-input-area{padding:12px;border-top:1px solid #f1f5f9;display:flex;gap:8px;align-items:flex-end;flex-shrink:0;background:#fff}',
    '.w-textarea{flex:1;resize:none;border:1.5px solid #e2e8f0;border-radius:10px;padding:8px 12px;font-size:13px;font-family:inherit;color:#1e293b;background:#f8fafc;outline:none;min-height:38px;max-height:110px;line-height:1.5;transition:border-color .15s}',
    '.w-textarea:focus{border-color:#6366f1;background:#fff}',
    '.w-textarea::placeholder{color:#94a3b8}',
    '.w-send{width:36px;height:36px;border-radius:8px;background:#6366f1;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;transition:background .15s,opacity .15s}',
    '.w-send:hover{background:#4f46e5}',
    '.w-send:disabled{opacity:.45;cursor:not-allowed}',
    '.w-send svg{width:16px;height:16px}',

    /* Source chips */
    '.w-sources{margin-top:6px;display:flex;flex-wrap:wrap;gap:4px}',
    '.w-chip{font-size:10px;padding:2px 7px;background:#e0e7ff;color:#4338ca;border-radius:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:160px}',

    /* Mobile */
    '@media(max-width:480px){.w-panel{width:calc(100vw - 32px);height:calc(100vh - 100px);max-height:calc(100vh - 100px)}}',
  ].join('');
  shadow.appendChild(styleEl);

  /* ── SVG icons ──────────────────────────────────────────────────────────── */
  function svgi(d) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  }
  var IC_CHAT  = svgi('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>');
  var IC_X     = svgi('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>');
  var IC_BOT   = svgi('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M9 11V7a3 3 0 0 1 6 0v4"/><circle cx="9" cy="16" r="1" fill="currentColor"/><circle cx="15" cy="16" r="1" fill="currentColor"/>');
  var IC_SEND  = svgi('<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>');

  /* ── Build DOM ──────────────────────────────────────────────────────────── */
  var panel = document.createElement('div');
  panel.className = 'w-panel';
  panel.innerHTML =
    '<div class="w-hdr">' +
      '<div class="w-hdr-icon">' + IC_BOT + '</div>' +
      '<div class="w-hdr-info">' +
        '<div class="w-hdr-name" id="wbn">Assistant</div>' +
        '<div class="w-hdr-status"><span class="w-dot"></span>Online</div>' +
      '</div>' +
      '<button class="w-close" id="wclose" aria-label="Close">' + IC_X + '</button>' +
    '</div>' +
    '<div class="w-msgs" id="wmsgs">' +
      '<div class="w-welcome" id="wwelcome">' +
        '<div class="w-welcome-icon">' + IC_BOT + '</div>' +
        '<div class="w-welcome-title">How can I help?</div>' +
        '<div class="w-welcome-sub">Ask me anything and I\'ll do my best to assist you.</div>' +
      '</div>' +
    '</div>' +
    '<div class="w-input-area">' +
      '<textarea class="w-textarea" id="winput" placeholder="Type a message\u2026" rows="1"></textarea>' +
      '<button class="w-send" id="wsend" aria-label="Send">' + IC_SEND + '</button>' +
    '</div>';

  var toggleBtn = document.createElement('button');
  toggleBtn.className = 'w-btn';
  toggleBtn.setAttribute('aria-label', 'Open chat');
  toggleBtn.innerHTML = IC_CHAT;

  shadow.appendChild(panel);
  shadow.appendChild(toggleBtn);

  /* ── Element refs ───────────────────────────────────────────────────────── */
  var msgsArea   = shadow.getElementById('wmsgs');
  var textarea   = shadow.getElementById('winput');
  var sendBtn    = shadow.getElementById('wsend');
  var botNameEl  = shadow.getElementById('wbn');
  var closeBtn   = shadow.getElementById('wclose');
  welcomeMsgEl   = shadow.getElementById('wwelcome');

  /* ── Helpers ────────────────────────────────────────────────────────────── */
  function esc(s) {
    return String(s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;')
      .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function scrollBot() { msgsArea.scrollTop = msgsArea.scrollHeight; }

  function setOpen(v) {
    isOpen = v;
    if (v) {
      panel.classList.add('open');
      toggleBtn.innerHTML = IC_X;
      toggleBtn.setAttribute('aria-label', 'Close chat');
      setTimeout(function(){ textarea.focus(); }, 240);
    } else {
      panel.classList.remove('open');
      toggleBtn.innerHTML = IC_CHAT;
      toggleBtn.setAttribute('aria-label', 'Open chat');
    }
  }

  function removeWelcome() {
    if (welcomeMsgEl) { welcomeMsgEl.remove(); welcomeMsgEl = null; }
  }

  function addRow(role, html, sources) {
    removeWelcome();
    var row = document.createElement('div');
    row.className = 'w-row ' + role;

    var av = document.createElement('div');
    av.className = 'w-avatar';
    av.innerHTML = IC_BOT;

    var bbl = document.createElement('div');
    bbl.className = 'w-bubble';
    bbl.innerHTML = html;

    if (sources && sources.length) {
      var sl = document.createElement('div');
      sl.className = 'w-sources';
      sources.forEach(function(s){
        var c = document.createElement('span');
        c.className = 'w-chip';
        c.title = s.doc_name;
        c.textContent = s.doc_name;
        sl.appendChild(c);
      });
      bbl.appendChild(sl);
    }

    row.appendChild(av);
    row.appendChild(bbl);
    msgsArea.appendChild(row);
    scrollBot();
    return bbl;
  }

  function showTyping() {
    var row = document.createElement('div');
    row.className = 'w-row assistant';
    row.id = 'wtyping';
    var av = document.createElement('div');
    av.className = 'w-avatar';
    av.innerHTML = IC_BOT;
    var ind = document.createElement('div');
    ind.className = 'w-typing';
    ind.innerHTML = '<div class="w-dot2"></div><div class="w-dot2"></div><div class="w-dot2"></div>';
    row.appendChild(av);
    row.appendChild(ind);
    msgsArea.appendChild(row);
    scrollBot();
  }

  function removeTyping() {
    var t = shadow.getElementById('wtyping');
    if (t) t.remove();
  }

  function setLoading(v) {
    isLoading = v;
    sendBtn.disabled = v;
    textarea.disabled = v;
  }

  /* ── Auto-resize textarea ───────────────────────────────────────────────── */
  textarea.addEventListener('input', function(){
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 110) + 'px';
  });

  /* ── Send message ───────────────────────────────────────────────────────── */
  function sendMessage() {
    var text = textarea.value.trim();
    if (!text || isLoading) return;

    textarea.value = '';
    textarea.style.height = 'auto';

    addRow('user', esc(text).replace(/\n/g,'<br>'), []);
    var historyToSend = history.slice();   /* snapshot before pushing */
    history.push({ role: 'user', content: text });

    setLoading(true);
    showTyping();

    fetch(apiBase + '/api/widget/' + token + '/chat/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, history: historyToSend }),
    })
    .then(function(res){
      if (!res.ok) {
        removeTyping();
        addRow('assistant', 'Sorry, something went wrong. Please try again.', []);
        setLoading(false);
        return;
      }

      var reader  = res.body.getReader();
      var decoder = new TextDecoder();
      var buf     = '';
      var aiText  = '';
      var aiBubble = null;

      function onLine(line) {
        line = line.trim();
        if (!line.startsWith('data:')) return;
        var json_str = line.slice(5).trim();
        if (!json_str) return;
        try {
          var evt = JSON.parse(json_str);
          if (evt.type === 'chunk') {
            if (!aiBubble) {
              removeTyping();
              removeWelcome();
              var row = document.createElement('div');
              row.className = 'w-row assistant';
              var av = document.createElement('div');
              av.className = 'w-avatar';
              av.innerHTML = IC_BOT;
              aiBubble = document.createElement('div');
              aiBubble.className = 'w-bubble';
              row.appendChild(av);
              row.appendChild(aiBubble);
              msgsArea.appendChild(row);
            }
            aiText += evt.content;
            aiBubble.innerHTML = esc(aiText).replace(/\n/g,'<br>');
            scrollBot();
          } else if (evt.type === 'done') {
            if (aiBubble && evt.sources && evt.sources.length) {
              var sl = document.createElement('div');
              sl.className = 'w-sources';
              evt.sources.forEach(function(s){
                var c = document.createElement('span');
                c.className = 'w-chip';
                c.title = s.doc_name;
                c.textContent = s.doc_name;
                sl.appendChild(c);
              });
              aiBubble.appendChild(sl);
            }
            history.push({ role: 'assistant', content: aiText });
            setLoading(false);
          } else if (evt.type === 'error') {
            removeTyping();
            addRow('assistant', 'Error: ' + esc(evt.message || 'Unknown error'), []);
            setLoading(false);
          }
        } catch(e) {}
      }

      function pump() {
        reader.read().then(function(r){
          if (r.done) {
            if (buf.trim()) onLine(buf);
            setLoading(false);
            return;
          }
          buf += decoder.decode(r.value, { stream: true });
          var parts = buf.split('\n');
          buf = parts.pop();
          parts.forEach(onLine);
          pump();
        }).catch(function(){
          removeTyping();
          setLoading(false);
        });
      }
      pump();
    })
    .catch(function(){
      removeTyping();
      addRow('assistant', 'Connection failed. Please check your internet connection.', []);
      setLoading(false);
    });
  }

  /* ── Event listeners ────────────────────────────────────────────────────── */
  toggleBtn.addEventListener('click', function(){ setOpen(!isOpen); });
  closeBtn.addEventListener('click',  function(){ setOpen(false); });
  sendBtn.addEventListener('click',   sendMessage);
  textarea.addEventListener('keydown', function(e){
    if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); sendMessage(); }
  });

  /* ── Fetch project name for header ─────────────────────────────────────── */
  fetch(apiBase + '/api/widget/' + token + '/')
    .then(function(r){ return r.json(); })
    .then(function(d){ if (d.name) botNameEl.textContent = d.name; })
    .catch(function(){});

}());
""".strip()


class WidgetScriptView(View):
    """
    GET /widget.js
    Serves the embeddable widget JavaScript with correct Content-Type and
    cache-friendly headers.  Allows any origin (it IS a public CDN-style file).
    """

    def get(self, request):
        response = HttpResponse(WIDGET_JS, content_type='application/javascript; charset=utf-8')
        response['Access-Control-Allow-Origin'] = '*'
        response['Cache-Control'] = 'public, max-age=3600'
        return response
