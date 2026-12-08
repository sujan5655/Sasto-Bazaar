from django.contrib import admin

from .models import AgentLog, SupportConversation, SupportMessage, SupportRequest

admin.site.register(SupportConversation)
admin.site.register(SupportMessage)
admin.site.register(AgentLog)
admin.site.register(SupportRequest)
