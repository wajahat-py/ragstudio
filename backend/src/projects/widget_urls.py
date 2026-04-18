from django.urls import path

from .widget_views import WidgetChatView, WidgetInfoView

urlpatterns = [
    path('<uuid:token>/',       WidgetInfoView.as_view(), name='widget-info'),
    path('<uuid:token>/chat/',  WidgetChatView.as_view(), name='widget-chat'),
]
