from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path

from workspaces.urls import invitation_urlpatterns
from projects.widget_views import WidgetScriptView

urlpatterns = [
    path('', lambda request: JsonResponse({'message': 'RAG API'})),
    path('admin/', admin.site.urls),
    path('api/auth/', include('users.urls')),
    path('api/workspaces/', include('workspaces.urls')),
    path('api/invitations/', include((invitation_urlpatterns, 'invitations'))),
    path('api/projects/', include(('projects.urls', 'projects'))),
    path('api/billing/', include(('billing.urls', 'billing'))),
    # Public widget endpoints (no auth required)
    path('api/widget/', include(('projects.widget_urls', 'widget'))),
    path('widget.js', WidgetScriptView.as_view(), name='widget-script'),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
