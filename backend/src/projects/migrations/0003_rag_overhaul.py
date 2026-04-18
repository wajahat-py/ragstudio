"""
Migration: RAG overhaul
- Remove task-management fields from Project (status, priority, due_date)
- Add RAG configuration fields (system_prompt, model, temperature, similarity_top_k)
- Create KnowledgeDocument, ChatSession, ChatMessage
"""
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

DEFAULT_SYSTEM_PROMPT = (
    "You are a helpful assistant with access to the provided knowledge base. "
    "Answer questions accurately and concisely based on the available documents. "
    "When referencing specific information, mention the source document name. "
    "If the knowledge base doesn't contain enough information to fully answer the question, "
    "say so clearly while providing what help you can."
)


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0002_initial'),
        ('workspaces', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # ── Remove old task-management fields ──────────────────────────────────
        migrations.RemoveField(model_name='project', name='status'),
        migrations.RemoveField(model_name='project', name='priority'),
        migrations.RemoveField(model_name='project', name='due_date'),

        # ── Add RAG configuration fields ───────────────────────────────────────
        migrations.AddField(
            model_name='project',
            name='system_prompt',
            field=models.TextField(default=DEFAULT_SYSTEM_PROMPT),
        ),
        migrations.AddField(
            model_name='project',
            name='model',
            field=models.CharField(
                choices=[
                    ('gpt-4o-mini', 'GPT-4o Mini (fast & affordable)'),
                    ('gpt-4o', 'GPT-4o (most capable)'),
                    ('gpt-4-turbo', 'GPT-4 Turbo'),
                ],
                default='gpt-4o-mini',
                max_length=50,
            ),
        ),
        migrations.AddField(
            model_name='project',
            name='temperature',
            field=models.FloatField(default=0.1),
        ),
        migrations.AddField(
            model_name='project',
            name='similarity_top_k',
            field=models.IntegerField(default=5),
        ),

        # ── KnowledgeDocument ──────────────────────────────────────────────────
        migrations.CreateModel(
            name='KnowledgeDocument',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('file', models.FileField(upload_to='documents/%Y/%m/%d/')),
                ('original_name', models.CharField(max_length=255)),
                ('file_type', models.CharField(max_length=20)),
                ('file_size', models.BigIntegerField()),
                ('status', models.CharField(
                    choices=[
                        ('pending', 'Pending'),
                        ('processing', 'Processing'),
                        ('ready', 'Ready'),
                        ('failed', 'Failed'),
                    ],
                    db_index=True,
                    default='pending',
                    max_length=20,
                )),
                ('error_message', models.TextField(blank=True)),
                ('chunk_count', models.IntegerField(default=0)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('processed_at', models.DateTimeField(blank=True, null=True)),
                ('project', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='documents',
                    to='projects.project',
                )),
                ('uploaded_by', models.ForeignKey(
                    null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name='uploaded_documents',
                    to=settings.AUTH_USER_MODEL,
                )),
            ],
            options={'ordering': ['-created_at']},
        ),

        # ── ChatSession ────────────────────────────────────────────────────────
        migrations.CreateModel(
            name='ChatSession',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('title', models.CharField(default='New Chat', max_length=255)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('project', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='sessions',
                    to='projects.project',
                )),
                ('created_by', models.ForeignKey(
                    null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name='chat_sessions',
                    to=settings.AUTH_USER_MODEL,
                )),
            ],
            options={'ordering': ['-updated_at']},
        ),

        # ── ChatMessage ────────────────────────────────────────────────────────
        migrations.CreateModel(
            name='ChatMessage',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('role', models.CharField(
                    choices=[('user', 'User'), ('assistant', 'Assistant')],
                    max_length=20,
                )),
                ('content', models.TextField()),
                ('sources', models.JSONField(default=list)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('session', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='messages',
                    to='projects.chatsession',
                )),
            ],
            options={'ordering': ['created_at']},
        ),
    ]
