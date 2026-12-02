<template>
    <div :class="['crm-shell', { 'sidebar-collapsed': isSidebarCollapsed }]">
        <aside class="crm-sidebar" aria-label="WhatsApp CRM navigation"
            :aria-hidden="isSidebarCollapsed ? 'true' : undefined"
            :inert="isSidebarCollapsed">
            <div class="sidebar-top">
                <router-link to="/home" class="sidebar-brand" title="Back to home">
                    <span class="brand-mark"><Icon name="message" /></span>
                    <span>
                        <strong>WhatsApp CRM</strong>
                        <small>Customer operations</small>
                    </span>
                </router-link>
                <button type="button" class="sidebar-toggle-button" title="Collapse navigation"
                    aria-label="Collapse navigation" @click="setSidebarCollapsed(true)">
                    <Icon name="panel-left-close" />
                </button>
            </div>

            <nav class="sidebar-nav">
                <button v-for="tab in tabs" :key="tab.id" type="button"
                    :class="{ active: activeTab === tab.id, soon: isComingSoonFeature(tab.id) }"
                    :aria-current="activeTab === tab.id ? 'page' : undefined"
                    @click="selectTab(tab.id)">
                    <Icon :name="tab.icon" />
                    <span>{{ tab.label }}</span>
                    <em v-if="tab.id === 'inbox' && totalUnread">{{ totalUnread }}</em>
                    <em v-else-if="isComingSoonFeature(tab.id)" class="soon-nav-badge">Soon</em>
                </button>
            </nav>

            <div class="sidebar-status">
                <span :class="['status-dot', statusClass]"></span>
                <div>
                    <strong>{{ connectionLabel }}</strong>
                    <small>Official Cloud API</small>
                </div>
            </div>
        </aside>

        <button v-if="isSidebarCollapsed" type="button" class="sidebar-restore-button" title="Show navigation"
            aria-label="Show navigation" @click="setSidebarCollapsed(false)">
            <Icon name="panel-left-open" />
        </button>

        <main :class="['crm-page', { 'crm-page-inbox': activeTab === 'inbox' }]">
        <section class="crm-header">
                <div class="header-copy">
                    <p class="eyebrow"><Icon name="message" /> WhatsApp CRM</p>
                    <h1>{{ activeTabTitle }}</h1>
                    <p class="subtitle">{{ activeTabSubtitle }}</p>
                    <div class="header-facts">
                        <span v-for="fact in activeHeaderFacts" :key="fact.label">
                            <strong>{{ fact.value }}</strong>
                            {{ fact.label }}
                        </span>
                    </div>
                </div>
            <div class="header-status">
                <div :class="['live-pill', { syncing: liveSync.refreshPending }]">
                    <Icon name="radio" />
                    <span>{{ liveStatusLabel }}</span>
                </div>
                <div class="status-box">
                    <span :class="['status-dot', statusClass]"></span>
                    <div>
                        <p class="status-label">{{ connectionLabel }}</p>
                        <p class="status-detail">Official WhatsApp Cloud API</p>
                    </div>
                </div>
            </div>
        </section>

        <div v-if="notice.text" :class="['notice', notice.type]">
            {{ notice.text }}
        </div>

        <button v-if="liveToast.text" type="button" class="live-toast" @click="openConversationFromNotice(liveToast.conversationId)">
            <span class="toast-icon"><Icon name="bell" /></span>
            <span>
                <strong>{{ liveToast.title }}</strong>
                <small>{{ liveToast.text }}</small>
            </span>
        </button>

        <section class="summary-strip">
            <article v-for="card in inboxSummaryCards" :key="card.label" :class="['summary-card', card.tone]">
                <span><Icon :name="card.icon" /></span>
                <div>
                    <p>{{ card.label }}</p>
                    <strong>{{ card.value }}</strong>
                    <small v-if="card.detail">{{ card.detail }}</small>
                </div>
            </article>
        </section>

        <section v-if="activeTab === 'setup'" class="panel setup-grid">
            <div class="setup-main">
                <div class="api-setup-banner">
                    <span class="api-setup-icon">
                        <Icon name="cloud" />
                    </span>
                    <div>
                        <p class="eyebrow inline"><Icon name="check" /> API-only workspace</p>
                        <h2>Official WhatsApp Cloud API</h2>
                        <p>Inbox sync, replies, campaigns, webhooks, and delivery status all run through the Meta API connection.</p>
                    </div>
                    <strong>Professional</strong>
                </div>

                <div class="form-grid">
                    <label>
                        <span>WhatsApp Business Account ID</span>
                        <input v-model="cloudForm.wabaId" type="text" placeholder="123456789012345" />
                    </label>
                    <label>
                        <span>Phone Number ID</span>
                        <input v-model="cloudForm.phoneNumberId" type="text" placeholder="123456789012345" />
                    </label>
                    <label>
                        <span>API Version</span>
                        <input v-model="cloudForm.apiVersion" type="text" placeholder="v26.0" />
                    </label>
                    <label>
                        <span>Meta App ID</span>
                        <input v-model="cloudForm.metaAppId" type="text" placeholder="Required for image templates and profile photo upload" />
                    </label>
                    <label>
                        <span>Permanent Access Token</span>
                        <input v-model="cloudForm.accessToken" type="password"
                            :placeholder="settings?.cloud?.accessTokenConfigured ? 'Stored on backend' : 'Paste token or use env var'" />
                    </label>
                    <label>
                        <span>App Secret</span>
                        <input v-model="cloudForm.appSecret" type="password"
                            :placeholder="settings?.cloud?.appSecretConfigured ? 'Stored on backend' : 'Paste app secret or use env var'" />
                    </label>
                    <label>
                        <span>Webhook Verify Token</span>
                        <input v-model="cloudForm.webhookVerifyToken" type="password"
                            :placeholder="settings?.cloud?.webhookVerifyTokenConfigured ? 'Stored on backend' : 'Create a verify token'" />
                    </label>
                    <label class="span-2">
                        <span>Public Webhook URL</span>
                        <input v-model="cloudForm.publicUrl" type="url" placeholder="https://your-domain.example/webhooks/whatsapp" />
                    </label>
                </div>

                <div class="action-row">
                    <button type="button" class="primary-btn" :disabled="savingSettings" @click="saveSettings">
                        {{ savingSettings ? 'Saving...' : 'Save Settings' }}
                    </button>
                    <button type="button" class="secondary-btn" :disabled="testingConnection" @click="testConnection">
                        {{ testingConnection ? 'Testing...' : 'Test Connection' }}
                    </button>
                </div>
            </div>

            <aside class="setup-side">
                <h3>Backend Status</h3>
                <div class="status-list">
                    <p><span>Meta App ID</span><strong>{{ metaAppIdStatusLabel }}</strong></p>
                    <p><span>Token</span><strong>{{ configuredLabel(settings?.cloud?.accessTokenConfigured, settings?.cloud?.accessTokenSource) }}</strong></p>
                    <p><span>App secret</span><strong>{{ configuredLabel(settings?.cloud?.appSecretConfigured, settings?.cloud?.appSecretSource) }}</strong></p>
                    <p><span>Verify token</span><strong>{{ configuredLabel(settings?.cloud?.webhookVerifyTokenConfigured, settings?.cloud?.webhookVerifyTokenSource) }}</strong></p>
                    <p><span>Webhook</span><strong>{{ settings?.webhook?.localUrl || 'Not started' }}</strong></p>
                    <p v-if="settings?.cloud?.businessPhone"><span>Business phone</span><strong>{{ settings.cloud.businessPhone }}</strong></p>
                </div>

                <div class="ngrok-tunnel-box">
                    <div class="webhook-health-head">
                        <div>
                            <h3>Ngrok Tunnel</h3>
                            <p :class="['webhook-state', ngrokStatusClass]">{{ ngrokStatusLabel }}</p>
                        </div>
                        <button type="button" class="secondary-btn icon-btn" title="Refresh ngrok status" @click="loadNgrokTunnel">
                            <Icon name="refresh" />
                        </button>
                    </div>
                    <div class="ngrok-form-grid">
                        <label class="span-2">
                            <span>Ngrok Auth Token</span>
                            <input v-model="ngrokForm.authtoken" type="password"
                                :placeholder="ngrokTunnel?.authtokenConfigured ? 'Stored on backend' : 'Paste ngrok auth token'" />
                        </label>
                        <label>
                            <span>Static Domain</span>
                            <input v-model="ngrokForm.domain" type="text" placeholder="Optional" />
                        </label>
                        <label>
                            <span>Region</span>
                            <select v-model="ngrokForm.region">
                                <option v-for="region in ngrokRegionOptions" :key="region.value" :value="region.value">
                                    {{ region.label }}
                                </option>
                            </select>
                        </label>
                    </div>
                    <div class="status-list webhook-status-list">
                        <p><span>Token</span><strong>{{ ngrokTokenLabel }}</strong></p>
                        <p class="webhook-status-row">
                            <span>Tunnel URL</span>
                            <strong>{{ ngrokPublicUrlLabel }}</strong>
                            <button type="button" title="Copy tunnel URL" :disabled="!ngrokTunnel?.publicUrl" @click="copyNgrokPublicUrl">
                                <Icon name="copy" />
                            </button>
                        </p>
                        <p class="webhook-status-row">
                            <span>Webhook URL</span>
                            <strong>{{ ngrokWebhookUrlLabel }}</strong>
                            <button type="button" title="Copy ngrok webhook URL" :disabled="!ngrokTunnel?.webhookUrl" @click="copyNgrokWebhookUrl">
                                <Icon name="copy" />
                            </button>
                        </p>
                        <p v-if="ngrokTunnel?.lastStartedAt"><span>Last start</span><strong>{{ shortDate(ngrokTunnel.lastStartedAt) }}</strong></p>
                    </div>
                    <div v-if="ngrokTunnel?.error" class="webhook-issues">
                        <p class="error">
                            <Icon name="alert" />
                            <span>{{ ngrokTunnel.error }}</span>
                        </p>
                    </div>
                    <div class="webhook-action-row">
                        <button type="button" class="secondary-btn action-btn" :disabled="savingNgrokTunnel" @click="saveNgrokTunnel">
                            <Icon :name="savingNgrokTunnel ? 'spinner' : 'check'" :spin="savingNgrokTunnel" />
                            <span>{{ savingNgrokTunnel ? 'Saving...' : 'Save Tunnel' }}</span>
                        </button>
                        <button type="button" class="primary-btn action-btn" :disabled="startingNgrokTunnel || ngrokTunnel?.running" @click="startNgrokTunnel">
                            <Icon :name="startingNgrokTunnel ? 'spinner' : 'play'" :spin="startingNgrokTunnel" />
                            <span>{{ startingNgrokTunnel ? 'Starting...' : 'Start' }}</span>
                        </button>
                        <button type="button" class="secondary-btn icon-btn" title="Stop ngrok tunnel"
                            :disabled="stoppingNgrokTunnel || !ngrokTunnel?.running" @click="stopNgrokTunnel">
                            <Icon :name="stoppingNgrokTunnel ? 'spinner' : 'ban'" :spin="stoppingNgrokTunnel" />
                        </button>
                    </div>
                </div>

                <div class="webhook-health-box">
                    <div class="webhook-health-head">
                        <div>
                            <h3>Webhook Inbox</h3>
                            <p :class="['webhook-state', webhookStatusClass]">{{ webhookStatusLabel }}</p>
                        </div>
                        <button type="button" class="secondary-btn icon-btn" title="Refresh webhook status" @click="loadWebhookHealth">
                            <Icon name="refresh" />
                        </button>
                    </div>
                    <div class="status-list webhook-status-list">
                        <p class="webhook-status-row">
                            <span>Public URL</span>
                            <strong>{{ webhookPublicUrlLabel }}</strong>
                            <button type="button" title="Copy public webhook URL" :disabled="!effectiveWebhookHealth.publicUrl" @click="copyPublicWebhookUrl">
                                <Icon name="copy" />
                            </button>
                        </p>
                        <p class="webhook-status-row">
                            <span>Local URL</span>
                            <strong>{{ webhookLocalUrlLabel }}</strong>
                            <button type="button" title="Copy local webhook URL" :disabled="!effectiveWebhookHealth.localUrl" @click="copyLocalWebhookUrl">
                                <Icon name="copy" />
                            </button>
                        </p>
                        <p><span>Meta verified</span><strong>{{ shortDate(effectiveWebhookHealth.lastVerificationAt) || 'Not verified' }}</strong></p>
                        <p><span>Callback check</span><strong>{{ webhookCallbackLabel }}</strong></p>
                        <p><span>Last event</span><strong>{{ shortDate(effectiveWebhookHealth.lastEventAt) || 'No events' }}</strong></p>
                        <p><span>Signature errors</span><strong>{{ shortDate(effectiveWebhookHealth.lastSignatureErrorAt) || 'None' }}</strong></p>
                    </div>
                    <div v-if="webhookIssueRows.length" class="webhook-issues">
                        <p v-for="issue in webhookIssueRows" :key="issue.text" :class="issue.severity">
                            <Icon :name="issue.severity === 'error' ? 'alert' : 'bell'" />
                            <span>{{ issue.text }}</span>
                        </p>
                    </div>
                    <div class="webhook-test-form">
                        <input v-model="webhookTest.phone" type="tel" placeholder="201000000001" />
                        <input v-model="webhookTest.name" type="text" placeholder="Webhook Test" />
                        <textarea v-model="webhookTest.body" rows="2" placeholder="Webhook test message"></textarea>
                    </div>
                    <div class="webhook-action-row">
                        <button type="button" class="secondary-btn action-btn" :disabled="checkingWebhook" @click="checkWebhookCallback">
                            <Icon :name="checkingWebhook ? 'spinner' : 'radio'" :spin="checkingWebhook" />
                            <span>{{ checkingWebhook ? 'Checking...' : 'Check Public Callback' }}</span>
                        </button>
                        <button type="button" class="primary-btn action-btn" :disabled="sendingWebhookTest" @click="sendLocalWebhookTest">
                            <Icon :name="sendingWebhookTest ? 'spinner' : 'inbox'" :spin="sendingWebhookTest" />
                            <span>{{ sendingWebhookTest ? 'Testing...' : 'Test Inbound' }}</span>
                        </button>
                    </div>
                </div>

                <div class="account-name-box">
                    <div class="account-name-head">
                        <div>
                            <h3>Account Name</h3>
                            <p>{{ accountNameDetail }}</p>
                        </div>
                        <button v-if="!editingAccountName" type="button" class="secondary-btn icon-btn" title="Change account name"
                            @click="startEditingAccountName">
                            <Icon name="edit" />
                        </button>
                    </div>
                    <div v-if="editingAccountName" class="account-name-editor">
                        <input ref="accountNameInput" v-model="accountNameForm.name" type="text" maxlength="80" placeholder="Account name"
                            @keydown.enter.prevent="saveAccountName" @keydown.esc.prevent="cancelAccountNameEdit" />
                        <div class="account-name-actions">
                            <button type="button" class="secondary-btn icon-btn" title="Cancel"
                                :disabled="savingAccountName" @click="cancelAccountNameEdit">
                                <Icon name="x" />
                            </button>
                            <button type="button" class="primary-btn icon-btn" title="Save account name"
                                :disabled="!canSaveAccountName" @click="saveAccountName">
                                <Icon :name="savingAccountName ? 'spinner' : 'check'" :spin="savingAccountName" />
                            </button>
                        </div>
                    </div>
                    <div v-else class="account-name-display">
                        <strong>{{ accountDisplayName }}</strong>
                        <span>{{ accountNameSourceLabel }}</span>
                    </div>
                </div>

                <div class="profile-photo-box">
                    <h3>Business Profile Photo</h3>
                    <div class="profile-photo-row">
                        <div class="profile-photo-preview">
                            <img v-if="businessProfilePhotoUrl" :src="businessProfilePhotoUrl" alt="Business profile" />
                            <Icon v-else name="user-circle" />
                        </div>
                        <div class="profile-photo-copy">
                            <strong>{{ settings?.businessProfile?.profilePictureFilename || 'No photo selected' }}</strong>
                            <span>{{ shortDate(settings?.businessProfile?.profilePictureUpdatedAt) || 'Cloud API' }}</span>
                        </div>
                        <input ref="profilePhotoInput" type="file" accept="image/jpeg,image/png" class="hidden" @change="updateBusinessProfilePicture" />
                        <button type="button" class="secondary-btn icon-btn" title="Change profile photo"
                            :disabled="updatingProfilePicture || settings?.mode !== 'cloud_api'"
                            @click="profilePhotoInput?.click()">
                            <Icon :name="updatingProfilePicture ? 'spinner' : 'camera'" :spin="updatingProfilePicture" />
                        </button>
                    </div>
                </div>

                <div class="test-message-box">
                    <h3>Send Test Message</h3>
                    <input v-model="testMessage.to" type="tel" placeholder="Recipient phone with country code" />
                    <textarea v-model="testMessage.body" rows="3" placeholder="Test message text"></textarea>
                    <button type="button" class="primary-btn" :disabled="!canSendTest || sendingTest" @click="sendTestMessage">
                        {{ sendingTest ? 'Sending...' : 'Send Test' }}
                    </button>
                </div>
            </aside>
        </section>

        <section v-if="activeTab === 'inbox'" class="inbox-layout">
            <div class="inbox-command-bar">
                <div class="inbox-command-copy">
                    <h2>Team Inbox</h2>
                    <p>{{ conversations.length }} conversation{{ conversations.length === 1 ? '' : 's' }} shown - {{ conversationFilterSummary }}</p>
                    <div class="inbox-metric-row" aria-label="Inbox summary">
                        <span v-for="card in inboxSummaryCards" :key="card.label" :class="['inbox-metric-pill', card.tone]">
                            <Icon :name="card.icon" />
                            <strong>{{ card.value }}</strong>
                            <small>{{ card.label }}</small>
                        </span>
                    </div>
                </div>
                <div class="toolbar-actions">
                    <span :class="['sync-status', { active: liveSync.eventBridge, busy: liveSync.refreshPending }]">
                        <Icon name="circle" />
                        {{ liveStatusLabel }}
                    </span>
                    <button type="button" :class="['secondary-btn', 'icon-btn', 'sound-toggle', { active: notificationSoundEnabled }]"
                        :title="notificationSoundEnabled ? 'Notification sound on' : 'Notification sound off'"
                        :aria-label="notificationSoundEnabled ? 'Turn notification sound off' : 'Turn notification sound on'"
                        @click="setNotificationSoundEnabled(!notificationSoundEnabled)">
                        <Icon :name="notificationSoundEnabled ? 'volume-2' : 'volume-x'" />
                    </button>
                    <button type="button" class="secondary-btn icon-btn" title="Refresh inbox" @click="manualRefreshInbox">
                        <Icon name="refresh" />
                    </button>
                    <button type="button" :class="['primary-btn', 'action-btn', 'new-chat-toggle', { active: isQuickChatOpen }]" @click="toggleQuickChat">
                        <Icon :name="isQuickChatOpen ? 'x' : 'chat'" />
                        <span>{{ isQuickChatOpen ? 'Close' : 'New Chat' }}</span>
                    </button>
                    <button type="button" class="secondary-btn action-btn" title="Send an approved template to new numbers" @click="openNewNumbersCampaign">
                        <Icon name="send" />
                        <span>New Numbers</span>
                    </button>
                </div>
            </div>

            <div class="inbox-state-strip" aria-label="Inbox state">
                <span>
                    <Icon name="inbox" />
                    <small>View</small>
                    <strong>{{ conversationFilterSummary }}</strong>
                </span>
                <span>
                    <Icon name="contacts" />
                    <small>Bulk selection</small>
                    <strong>{{ selectedConversationIds.length ? `${selectedConversationIds.length} selected` : 'None selected' }}</strong>
                </span>
                <span>
                    <Icon name="templates" />
                    <small>Reply window</small>
                    <strong>{{ selectedConversation ? selectedConversationWindowLabel : 'Select a chat' }}</strong>
                </span>
            </div>

            <form v-if="isQuickChatOpen" class="quick-chat-card" @submit.prevent="startQuickChat">
                <div class="quick-chat-header">
                    <div class="quick-chat-title">
                        <Icon name="chat" />
                        <div>
                            <strong>New Chat</strong>
                            <span>{{ canUseInAppMessaging ? 'Create, assign, and reply from one place' : 'Cloud API not connected' }}</span>
                        </div>
                    </div>
                    <span :class="['quick-chat-mode', { connected: canUseInAppMessaging }]">
                        {{ canUseInAppMessaging ? 'Ready to send templates' : 'Open draft only' }}
                    </span>
                </div>
                <div class="quick-chat-fields">
                    <label>
                        <span>Phone</span>
                        <input ref="quickChatPhoneInputRef" v-model="quickChat.phone" type="tel" placeholder="201234567890" autocomplete="tel" />
                    </label>
                    <label>
                        <span>Name</span>
                        <input v-model="quickChat.name" type="text" placeholder="Contact name" autocomplete="name" />
                    </label>
                    <label>
                        <span>Stage</span>
                        <select v-model="quickChat.leadStage">
                            <option v-for="stage in leadStages" :key="stage" :value="stage">{{ stage }}</option>
                        </select>
                    </label>
                    <label>
                        <span>Agent</span>
                        <input v-model="quickChat.assignedAgent" type="text" placeholder="Assigned agent" />
                    </label>
                    <label>
                        <span>Follow-up</span>
                        <input v-model="quickChat.followUpAt" type="date" />
                    </label>
                    <label class="span-2">
                        <span>Tags</span>
                        <input v-model="quickChat.tagsText" type="text" placeholder="vip, support, pricing" />
                    </label>
                    <label class="span-2 quick-chat-message">
                        <span>Draft</span>
                        <textarea v-model="quickChat.message" rows="3" placeholder="Message draft for the composer"></textarea>
                    </label>
                </div>
                <div class="quick-chat-template">
                    <div class="quick-chat-template-copy">
                        <strong>
                            New Customer Template
                            <em v-if="templatesFeatureDisabled" class="inline-coming-soon">Coming Soon</em>
                        </strong>
                        <span>{{ templatesFeatureDisabled ? comingSoonFeatureMessage : 'Use an approved template to start a chat with a new or inactive customer.' }}</span>
                    </div>
                    <select v-model="quickChat.templateId" :disabled="templatesFeatureDisabled || !approvedTemplates.length" @change="setQuickChatTemplateFromSelection">
                        <option value="">No template</option>
                        <option v-for="template in approvedTemplates" :key="template.id" :value="template.id"
                            :data-template-id="template.id" :data-template-name="template.name" :data-language="template.language">
                            {{ template.name }} ({{ template.language }})
                        </option>
                    </select>
                    <input v-model="quickChat.templateLanguage" type="text" placeholder="en_US" :disabled="templatesFeatureDisabled" />
                    <input v-model="quickChat.templateVariablesText" type="text" placeholder="Variables, comma separated" :disabled="templatesFeatureDisabled" />
                    <div v-if="selectedQuickChatTemplateNeedsHeaderImage" class="template-image-picker compact">
                        <input ref="quickChatTemplateImageInput" type="file" class="hidden" :accept="TEMPLATE_IMAGE_ACCEPT" @change="handleQuickChatTemplateImageSelect" />
                        <Icon name="image" />
                        <span>
                            <strong>{{ templateImageLabel(quickChat.templateHeaderImage || templateDefaultHeaderImage(selectedQuickChatTemplate), 'Header image needed') }}</strong>
                            <small :class="{ warning: templateImageSizeError(quickChat.templateHeaderImage) }">{{ templateImageMetaLabel(quickChat.templateHeaderImage || templateDefaultHeaderImage(selectedQuickChatTemplate)) }}</small>
                        </span>
                        <div class="row-actions">
                            <button type="button" class="secondary-btn icon-btn" title="Choose image" @click="openQuickChatTemplateImagePicker">
                                <Icon name="upload" />
                            </button>
                            <button type="button" class="secondary-btn icon-btn" title="Remove image" :disabled="!quickChat.templateHeaderImage" @click="clearQuickChatTemplateImage">
                                <Icon name="x" />
                            </button>
                        </div>
                    </div>
                    <span :class="['template-inline-status', quickChatTemplateDisabledReason ? 'warning' : 'ready']">
                        {{ quickChatTemplateReadinessLabel }}
                    </span>
                    <button type="button" class="secondary-btn action-btn" :disabled="!canSendQuickChatTemplate || startingChat"
                        :title="quickChatTemplateDisabledReason" @click="startQuickChatWithTemplate">
                        <Icon :name="startingChat ? 'spinner' : 'send'" :spin="startingChat" />
                        <span>{{ templatesFeatureDisabled ? 'Coming Soon' : startingChat ? 'Sending...' : 'Send Template' }}</span>
                    </button>
                </div>
                <div class="quick-chat-actions">
                    <button type="button" class="secondary-btn" @click="closeQuickChat">Cancel</button>
                    <button type="submit" class="primary-btn action-btn" :disabled="!normalizePhone(quickChat.phone) || startingChat">
                        <Icon :name="startingChat ? 'spinner' : 'chat'" :spin="startingChat" />
                        <span>{{ startingChat ? 'Opening...' : 'Open Chat' }}</span>
                    </button>
                </div>
            </form>

            <div class="inbox-workspace-scroll" role="region" aria-label="Inbox workspace">
                <div class="inbox-workspace">
            <aside class="conversation-panel">
                <div class="panel-heading">
                    <div>
                        <h3>Conversations</h3>
                        <p>{{ openConversationCount }} open - {{ unreadConversationCount }} unread chat{{ unreadConversationCount === 1 ? '' : 's' }}</p>
                    </div>
                    <button type="button" :class="['secondary-btn', 'icon-btn', 'unread-filter-toggle', { active: conversationFilters.unreadOnly }]"
                        title="Toggle unread conversations" @click="toggleUnreadOnly">
                        <Icon name="bell" />
                        <span v-if="totalUnread">{{ totalUnread }}</span>
                    </button>
                </div>
                <div class="conversation-controls-scroll" aria-label="Conversation filters and bulk actions">
                    <div class="filter-stack">
                        <input v-model="conversationFilters.search" type="search" placeholder="Search conversations" @input="loadConversations" />
                        <details class="conversation-filter-drawer">
                            <summary>
                                <span>Filters</span>
                                <small>{{ conversationFilterSummary }}</small>
                            </summary>
                            <div class="conversation-filter-grid">
                                <div class="filter-row">
                                    <select v-model="conversationFilters.status" @change="loadConversations">
                                        <option value="all">All</option>
                                        <option value="open">Open</option>
                                        <option value="closed">Closed</option>
                                    </select>
                                    <select v-model="conversationFilters.leadStage" @change="loadConversations">
                                        <option value="all">All stages</option>
                                        <option v-for="stage in leadStages" :key="stage" :value="stage">{{ stage }}</option>
                                    </select>
                                </div>
                                <div class="filter-row">
                                    <input v-model="conversationFilters.assignedAgent" type="text" placeholder="Agent" @input="loadConversations" />
                                    <input v-model="conversationFilters.tag" type="text" placeholder="Tag" @input="loadConversations" />
                                </div>
                                <div class="filter-actions">
                                    <label class="check-row">
                                        <input v-model="conversationFilters.unreadOnly" type="checkbox" @change="loadConversations" />
                                        <span>Unread only</span>
                                    </label>
                                    <button type="button" class="text-btn icon-text-btn" @click="resetConversationFilters">
                                        <Icon name="x" />
                                        <span>Clear</span>
                                    </button>
                                </div>
                            </div>
                        </details>
                    </div>

                    <details class="bulk-send-drawer">
                        <summary>
                            <span>
                                <strong>Bulk actions</strong>
                                <small>{{ selectedConversationIds.length ? `${selectedConversationIds.length} selected` : `${conversations.length} visible` }}</small>
                            </span>
                            <Icon name="send" />
                        </summary>
                        <form class="bulk-send-card" @submit.prevent="sendBulkConversationMessage">
                            <div class="bulk-send-head">
                                <label class="check-row">
                                    <input type="checkbox" :checked="allVisibleConversationsSelected"
                                        :disabled="!conversations.length || bulkSending || deletingConversations"
                                        @change="toggleAllVisibleConversations" />
                                    <span>
                                        <strong>{{ selectedConversationIds.length ? `${selectedConversationIds.length} selected` : 'Select chats' }}</strong>
                                        <small>{{ conversations.length }} visible</small>
                                    </span>
                                </label>
                                <div class="bulk-send-tools">
                                    <button type="button" class="text-btn icon-text-btn" :disabled="bulkSending || deletingConversations || !canUseInAppMessaging"
                                        @click="openBulkMediaPicker">
                                        <Icon name="paperclip" />
                                        <span>Attach</span>
                                    </button>
                                    <button type="button" class="text-btn icon-text-btn" :disabled="(!selectedConversationIds.length && !bulkMediaFiles.length) || bulkSending || deletingConversations"
                                        @click="clearConversationSelection">
                                        <Icon name="x" />
                                        <span>Clear</span>
                                    </button>
                                    <button type="button" class="text-btn icon-text-btn danger-text" :disabled="!canDeleteSelectedConversations"
                                        @click="deleteSelectedConversations">
                                        <Icon :name="deletingConversations ? 'spinner' : 'trash'" :spin="deletingConversations" />
                                        <span>{{ deletingConversations ? 'Deleting...' : 'Delete' }}</span>
                                    </button>
                                </div>
                            </div>
                            <input ref="bulkMediaInput" type="file" class="hidden" :accept="WHATSAPP_MEDIA_ACCEPT" multiple @change="handleBulkMediaSelect" />
                            <textarea v-model="bulkMessage" rows="2" placeholder="Message selected chats or attach media"
                                :disabled="bulkSending || deletingConversations || !canUseInAppMessaging"></textarea>
                            <div v-if="bulkMediaFiles.length" class="bulk-media-list">
                                <div v-for="file in bulkMediaFiles" :key="file.path" class="bulk-media-row">
                                    <Icon :name="campaignMediaIcon(file)" />
                                    <span>
                                        <strong>{{ file.name }}</strong>
                                        <small :class="{ warning: campaignMediaSizeError(file) }">{{ campaignMediaMetaLabel(file) }}</small>
                                    </span>
                                    <button type="button" class="secondary-btn icon-btn" title="Remove attachment"
                                        :disabled="bulkSending || deletingConversations" @click="removeBulkMedia(file.path)">
                                        <Icon name="x" />
                                    </button>
                                </div>
                            </div>
                            <div class="bulk-send-actions">
                                <span>{{ bulkSendStatusLabel }}</span>
                                <button type="submit" class="primary-btn action-btn" :disabled="!canSendBulkMessage">
                                    <Icon :name="bulkSending ? 'spinner' : 'send'" :spin="bulkSending" />
                                    <span>{{ bulkSending ? 'Sending...' : 'Send' }}</span>
                                </button>
                            </div>
                        </form>
                    </details>
                </div>

                <div class="conversation-list" aria-label="Conversations">
                    <div v-if="loadingConversations" class="empty-state">Loading conversations...</div>
                    <div v-else-if="!conversations.length" class="empty-state">No conversations yet.</div>
                    <template v-else>
                        <div v-for="conversation in conversations" :key="conversation.id"
                            :class="['conversation-row', { selected: selectedConversationIds.includes(conversation.id) }]">
                            <label class="conversation-select" title="Select chat" @click.stop>
                                <input type="checkbox" :checked="selectedConversationIds.includes(conversation.id)"
                                    :disabled="bulkSending || deletingConversations"
                                    @change.stop="toggleConversationSelection(conversation.id)" />
                            </label>
                            <button type="button"
                                :class="['conversation-item', { active: selectedConversationId === conversation.id, unread: conversation.unreadCount }]"
                                @click="selectConversation(conversation.id)">
                                <div class="avatar">
                                    {{ initials(conversation.contact?.name || conversation.title || conversation.phone) }}
                                </div>
                                <div class="conversation-copy">
                                    <div class="conversation-top">
                                        <div class="conversation-title-stack">
                                            <strong>{{ conversation.contact?.name || conversation.title || conversation.phone }}</strong>
                                            <small v-if="conversationDisplayId(conversation)">
                                                {{ conversationDisplayId(conversation) }}
                                            </small>
                                        </div>
                                        <div class="conversation-time-stack">
                                            <span>{{ shortDate(conversation.lastMessageAt || conversation.updatedAt) }}</span>
                                            <em v-if="conversation.unreadCount">{{ conversation.unreadCount }}</em>
                                        </div>
                                    </div>
                                    <p>{{ conversationPreviewText(conversation) }}</p>
                                    <div class="chip-row">
                                        <span :class="['chip', conversation.status]">{{ conversation.status }}</span>
                                        <span class="chip">{{ conversation.leadStage }}</span>
                                        <span v-if="conversation.unreadCount" class="chip unread">{{ conversation.unreadCount }} unread</span>
                                    </div>
                                </div>
                            </button>
                        </div>
                    </template>
                </div>
            </aside>

            <main class="chat-panel">
                <div v-if="!selectedConversation" class="empty-state tall">Select a conversation.</div>
                <template v-else>
                    <header class="chat-header">
                        <div class="chat-title">
                            <div class="avatar large">{{ initials(selectedCustomerName) }}</div>
                            <div>
                                <h2>{{ selectedCustomerName }}</h2>
                                <p>{{ conversationDisplayId(selectedConversation) }}<span v-if="selectedConversation.assignedAgent"> - {{ selectedConversation.assignedAgent }}</span></p>
                            </div>
                        </div>
                        <div class="header-actions">
                            <button type="button" class="secondary-btn icon-btn" title="Refresh conversation" @click="manualRefreshInbox">
                                <Icon name="refresh" />
                            </button>
                            <button type="button" class="secondary-btn" @click="toggleConversationStatus">
                                {{ selectedConversation.status === 'open' ? 'Close' : 'Open' }}
                            </button>
                            <button type="button" class="secondary-btn action-btn" @click="copySelectedPhone">
                                <Icon name="copy" />
                                <span>Copy ID</span>
                            </button>
                        </div>
                    </header>

                    <section class="chat-triage-bar" aria-label="Conversation triage">
                        <div class="triage-summary">
                            <span :class="['chip', selectedConversation.status]">{{ selectedConversation.status }}</span>
                            <span class="chip">{{ selectedConversation.leadStage }}</span>
                            <span v-if="selectedConversation.lastInboundAt" class="chip">Last inbound {{ shortDate(selectedConversation.lastInboundAt) }}</span>
                            <span :class="['chip', selectedConversationWindow.active ? 'open' : 'failed']">{{ selectedConversationWindowLabel }}</span>
                            <span v-if="notes.length" class="chip">{{ notes.length }} note{{ notes.length === 1 ? '' : 's' }}</span>
                        </div>
                        <div class="triage-grid inline-triage-grid">
                            <label>
                                <span>Stage</span>
                                <select v-model="conversationPatch.leadStage" @change="saveConversationPatch">
                                    <option v-for="stage in leadStages" :key="stage" :value="stage">{{ stage }}</option>
                                </select>
                            </label>
                            <label>
                                <span>Agent</span>
                                <input v-model="conversationPatch.assignedAgent" type="text" placeholder="Agent name" @change="saveConversationPatch" />
                            </label>
                            <label>
                                <span>Follow-up</span>
                                <input v-model="conversationPatch.followUpAt" type="date" @change="saveConversationPatch" />
                            </label>
                            <label>
                                <span>Tags</span>
                                <input v-model="conversationPatch.tagsText" type="text" placeholder="vip, support" @change="saveConversationPatch" />
                            </label>
                        </div>
                    </section>

                    <details class="chat-context-drawer" :open="selectedConversationWindow.requiresTemplate">
                        <summary>
                            <span>Templates and notes</span>
                            <small>{{ templatesFeatureDisabled ? 'Templates coming soon' : `${templates.length} templates` }} - {{ notes.length }} notes</small>
                        </summary>
                        <div class="chat-context-grid">
                            <section class="detail-card template-send template-send-card">
                                <div class="detail-card-title">
                                    <div>
                                        <h3>
                                            Template
                                            <em v-if="templatesFeatureDisabled" class="inline-coming-soon">Coming Soon</em>
                                        </h3>
                                        <p>{{ templatesFeatureDisabled ? comingSoonFeatureMessage : `${approvedTemplates.length} approved - ${draftTemplates.length} draft` }}</p>
                                    </div>
                                    <Icon name="templates" />
                                </div>
                                <div class="template-send-fields">
                                    <label class="template-select-field">
                                        <span>Approved template</span>
                                        <select ref="templateSendSelectRef" v-model="templateSend.templateId"
                                            :disabled="templatesFeatureDisabled || !approvedTemplates.length" @change="setTemplateSendFromSelection">
                                            <option value="">Choose template</option>
                                            <option v-for="template in approvedTemplates" :key="template.id" :value="template.id"
                                                :data-template-id="template.id" :data-template-name="template.name" :data-language="template.language">
                                                {{ template.name }} ({{ template.language }})
                                            </option>
                                        </select>
                                    </label>
                                    <label>
                                        <span>Language</span>
                                        <input v-model="templateSend.language" type="text" placeholder="en_US" :disabled="templatesFeatureDisabled" />
                                    </label>
                                    <label class="template-variable-field">
                                        <span>Variables</span>
                                        <input v-model="templateSend.variablesText" type="text" placeholder="Variables, comma separated" :disabled="templatesFeatureDisabled" />
                                    </label>
                                </div>
                                <div v-if="selectedTemplateSendNeedsHeaderImage" class="template-image-picker compact">
                                    <input ref="templateSendHeaderImageInput" type="file" class="hidden" :accept="TEMPLATE_IMAGE_ACCEPT" @change="handleTemplateSendHeaderImageSelect" />
                                    <Icon name="image" />
                                    <span>
                                        <strong>{{ templateImageLabel(templateSend.headerImage || templateDefaultHeaderImage(selectedTemplateSendTemplate), 'Header image needed') }}</strong>
                                        <small :class="{ warning: templateImageSizeError(templateSend.headerImage) }">{{ templateImageMetaLabel(templateSend.headerImage || templateDefaultHeaderImage(selectedTemplateSendTemplate)) }}</small>
                                    </span>
                                    <div class="row-actions">
                                        <button type="button" class="secondary-btn icon-btn" title="Choose image" @click="openTemplateSendHeaderImagePicker">
                                            <Icon name="upload" />
                                        </button>
                                        <button type="button" class="secondary-btn icon-btn" title="Remove image" :disabled="!templateSend.headerImage" @click="clearTemplateSendHeaderImage">
                                            <Icon name="x" />
                                        </button>
                                    </div>
                                </div>
                                <div class="template-preview-card">
                                    <div>
                                        <strong>{{ selectedTemplateSendTemplate?.name || 'Template preview' }}</strong>
                                        <span>{{ selectedTemplateSendTemplate?.language || 'No language selected' }}</span>
                                    </div>
                                    <p>{{ templateSendPreview }}</p>
                                    <small :class="['template-send-status', templateSendStatusTone]">
                                        {{ templateSendReadinessLabel }}
                                    </small>
                                </div>
                                <div class="template-send-actions">
                                    <button type="button" class="secondary-btn action-btn" :disabled="syncingTemplates || templatesFeatureDisabled" @click="syncTemplatesFromMeta">
                                        <Icon :name="syncingTemplates ? 'spinner' : 'refresh'" :spin="syncingTemplates" />
                                        <span>{{ syncingTemplates ? 'Syncing...' : 'Sync Meta' }}</span>
                                    </button>
                                    <button type="button" class="primary-btn action-btn" :disabled="!canSendSelectedTemplate || sendingTemplate"
                                        :title="templateSendDisabledReason" @click="sendSelectedTemplate">
                                        <Icon :name="sendingTemplate ? 'spinner' : 'send'" :spin="sendingTemplate" />
                                        <span>{{ templatesFeatureDisabled ? 'Coming Soon' : sendingTemplate ? 'Sending...' : 'Send Template' }}</span>
                                    </button>
                                </div>
                            </section>

                            <section class="detail-card team-notes">
                                <div class="notes-composer">
                                    <div>
                                        <h3>Team Notes</h3>
                                        <p>{{ notes.length }} notes</p>
                                    </div>
                                    <textarea v-model="noteText" rows="2" placeholder="Add an internal note"></textarea>
                                    <button type="button" class="secondary-btn" :disabled="!noteText.trim()" @click="addNote">Add Note</button>
                                </div>
                                <div class="notes-list">
                                    <div v-if="!notes.length" class="empty-state compact">No notes yet.</div>
                                    <article v-for="note in notes" :key="note.id">
                                        <p>{{ note.text }}</p>
                                        <span>{{ note.author }} - {{ shortDate(note.createdAt) }}</span>
                                    </article>
                                </div>
                            </section>
                        </div>
                    </details>

                    <div class="chat-workbench">
                        <section class="chat-thread" aria-label="Conversation thread">
                            <div v-if="composerDisabledReason" class="composer-warning">
                                {{ composerDisabledReason }}
                            </div>

                            <div ref="messageListRef" class="message-list">
                                <div v-if="loadingMessages" class="empty-state">Loading messages...</div>
                                <div v-else-if="!messages.length" class="empty-state">No messages in this conversation yet.</div>
                                <div v-for="message in messages" v-else :key="message.id" :class="['message-bubble', message.direction, messageStatusTone(message), { 'api-accepted': isOutboundAccepted(message) }]">
                                    <div v-if="shouldShowMessageMedia(message)" class="message-media">
                                        <img v-if="canPreviewImage(message)" :src="messageMediaUrl(message)" :alt="message.media.caption || message.media.filename || 'WhatsApp image'"
                                            @error="markMediaError(message)" />
                                        <video v-else-if="canPreviewVideo(message)" :src="messageMediaUrl(message)" controls preload="metadata"
                                            @error="markMediaError(message)"></video>
                                        <a v-else-if="messageMediaUrl(message) && !mediaErrors[message.id]" class="media-download" :href="messageMediaUrl(message)" target="_blank" rel="noopener">
                                            <Icon :name="mediaIcon(message)" />
                                            <span>{{ message.media.filename || message.media.mimeType || message.type }}</span>
                                        </a>
                                        <div v-else class="media-unavailable">
                                            <Icon :name="mediaIcon(message)" />
                                            <span>{{ mediaStatusText(message) }}</span>
                                        </div>
                                        <small v-if="message.media.filename || message.media.mimeType">
                                            {{ message.media.filename || message.media.mimeType }}
                                        </small>
                                    </div>
                                    <p v-if="displayMessageText(message)" :class="['message-copy', { 'status-only': isStatusOnlyMessageText(message) }]">{{ displayMessageText(message) }}</p>
                                    <div class="message-meta">
                                        <span>{{ shortDate(message.timestamp) }}</span>
                                        <span v-if="message.direction === 'outbound'" :class="['delivery-status', messageStatusTone(message)]">
                                            {{ messageStatusLabel(message) }}
                                        </span>
                                        <span v-if="message.error" class="failed">{{ message.error }}</span>
                                        <span v-if="messageDeliveryReason(message)" class="delivery-reason">{{ messageDeliveryReason(message) }}</span>
                                    </div>
                                </div>
                            </div>

                            <div class="quick-replies">
                                <button v-for="reply in quickReplies" :key="reply" type="button"
                                    :disabled="Boolean(normalComposerBlockedReason)"
                                    @click="composer = reply">
                                    {{ reply }}
                                </button>
                            </div>

                            <footer class="composer">
                                <div class="composer-shell">
                                    <textarea ref="composerInputRef" v-model="composer" rows="3" :placeholder="normalComposerPlaceholder"
                                        :disabled="Boolean(normalComposerBlockedReason)"></textarea>
                                    <div v-if="replyMedia" class="attached-media">
                                        <img v-if="replyMediaPreviewUrl && replyMedia.mediaType === 'image'" :src="replyMediaPreviewUrl" alt="Selected media" />
                                        <video v-else-if="replyMediaPreviewUrl && replyMedia.mediaType === 'video'" :src="replyMediaPreviewUrl" muted playsinline preload="metadata"></video>
                                        <Icon v-else :name="campaignMediaIcon(replyMedia)" />
                                        <span>
                                            <strong>{{ replyMedia.name }}</strong>
                                            <small :class="{ warning: replyMediaLimitError }">{{ campaignMediaMetaLabel(replyMedia) }}</small>
                                        </span>
                                        <button type="button" class="icon-btn flat" title="Remove media" @click="clearReplyMedia">
                                            <Icon name="x" />
                                        </button>
                                    </div>
                                    <div v-if="emojiPickerOpen" class="emoji-panel">
                                        <button v-for="emoji in emojiOptions" :key="emoji" type="button" @click="insertEmoji(emoji)">
                                            {{ emoji }}
                                        </button>
                                    </div>
                                    <div class="composer-tools">
                                        <input ref="replyMediaInput" type="file" :accept="WHATSAPP_MEDIA_ACCEPT" class="hidden" @change="selectReplyMedia" />
                                        <button type="button" class="secondary-btn icon-btn" title="Attach media"
                                            :disabled="Boolean(normalComposerBlockedReason)"
                                            @click="replyMediaInput?.click()">
                                            <Icon name="paperclip" />
                                        </button>
                                        <button type="button" :class="['secondary-btn', 'icon-btn', { active: emojiPickerOpen }]" title="Insert emoji"
                                            @click="emojiPickerOpen = !emojiPickerOpen">
                                            <Icon name="smile" />
                                        </button>
                                    </div>
                                </div>
                                <button type="button" class="primary-btn" :disabled="!canSendReply || sendingMessage" :title="normalComposerBlockedReason" @click="sendReply">
                                    <Icon name="send" />
                                    <span>{{ sendingMessage ? 'Sending...' : normalReplyButtonLabel }}</span>
                                </button>
                            </footer>
                        </section>
                    </div>
                </template>
            </main>
                </div>
            </div>
        </section>

        <section v-if="activeTab === 'contacts'" class="panel">
            <div class="section-toolbar">
                <div>
                    <h2>Contacts</h2>
                    <p>{{ contacts.length }} contact{{ contacts.length === 1 ? '' : 's' }}</p>
                </div>
                <div class="toolbar-actions">
                    <input ref="contactImportInput" type="file" accept=".csv,.xlsx,.xls" class="hidden" @change="importContactsFile" />
                    <button type="button" class="secondary-btn action-btn" @click="contactImportInput?.click()">
                        <Icon name="upload" />
                        <span>Import CSV/XLSX</span>
                    </button>
                    <button type="button" class="secondary-btn action-btn" :disabled="!contacts.length" @click="exportContacts('csv')">
                        <Icon name="download" />
                        <span>Export CSV</span>
                    </button>
                    <button type="button" class="secondary-btn action-btn" :disabled="!contacts.length" @click="exportContacts('json')">
                        <Icon name="file" />
                        <span>Export JSON</span>
                    </button>
                    <button type="button" class="primary-btn action-btn" :disabled="!contacts.length" @click="exportContacts('xlsx')">
                        <Icon name="spreadsheet" />
                        <span>Export XLSX</span>
                    </button>
                    <button type="button" class="danger-btn action-btn" :disabled="!selectedContactIds.length" @click="removeSelectedContacts">
                        <Icon name="trash" />
                        <span>Delete Selected</span>
                    </button>
                    <button type="button" class="secondary-btn action-btn" :disabled="selectedContactIds.length !== 1" @click="startSelectedContactChat">
                        <Icon name="chat" />
                        <span>Open Selected Chat</span>
                    </button>
                </div>
            </div>

            <div class="contact-overview-grid">
                <article v-for="card in contactSummaryCards" :key="card.label" :class="['contact-overview-card', card.tone]">
                    <span class="metric-icon"><Icon :name="card.icon" /></span>
                    <div>
                        <p>{{ card.label }}</p>
                        <strong>{{ card.value }}</strong>
                        <small>{{ card.detail }}</small>
                    </div>
                </article>
            </div>

            <div class="contact-studio">
                <div class="contact-studio-copy">
                    <span class="metric-icon"><Icon name="contacts" /></span>
                    <div>
                        <strong>{{ contactForm.id ? 'Edit contact profile' : 'Create contact profile' }}</strong>
                        <small>Keep each record campaign-ready with stage, tags, and follow-up date.</small>
                    </div>
                </div>
                <div class="contact-editor">
                    <label>
                        <span>Name</span>
                        <input v-model="contactForm.name" type="text" placeholder="Customer name" />
                    </label>
                    <label>
                        <span>Phone</span>
                        <input v-model="contactForm.phone" type="tel" placeholder="201234567890" />
                    </label>
                    <label>
                        <span>Stage</span>
                        <select v-model="contactForm.leadStage">
                            <option v-for="stage in leadStages" :key="stage" :value="stage">{{ stage }}</option>
                        </select>
                    </label>
                    <label>
                        <span>Tags</span>
                        <input v-model="contactForm.tagsText" type="text" placeholder="vip, pricing, cairo" />
                    </label>
                    <label>
                        <span>Follow-up</span>
                        <input v-model="contactForm.followUpAt" type="date" />
                    </label>
                    <div class="contact-editor-actions">
                        <button type="button" class="primary-btn action-btn" @click="saveContact">
                            <Icon :name="contactForm.id ? 'check' : 'contacts'" />
                            <span>{{ contactForm.id ? 'Update' : 'Add' }}</span>
                        </button>
                        <button type="button" class="secondary-btn" @click="resetContactForm">Clear</button>
                    </div>
                </div>
            </div>

            <div class="contact-filters">
                <input v-model="contactFilters.search" type="search" placeholder="Search contacts" @input="loadContacts" />
                <select v-model="contactFilters.leadStage" @change="loadContacts">
                    <option value="all">All stages</option>
                    <option v-for="stage in leadStages" :key="stage" :value="stage">{{ stage }}</option>
                </select>
                <input v-model="contactFilters.tag" type="text" placeholder="Tag" @input="loadContacts" />
                <button type="button" class="secondary-btn action-btn" @click="clearContactFilters">
                    <Icon name="x" />
                    <span>Clear</span>
                </button>
            </div>

            <div v-if="!contacts.length" class="empty-state tall polished-empty">
                <Icon name="contacts" />
                <strong>No contacts match this view</strong>
                <small>Add a contact above, import a CSV/XLSX file, or clear filters to show the full CRM database.</small>
            </div>
            <div v-else class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th><input type="checkbox" :checked="allContactsSelected" @change="toggleAllContacts" /></th>
                            <th>Name</th>
                            <th>Phone</th>
                            <th>WhatsApp ID</th>
                            <th>Tags</th>
                            <th>Source</th>
                            <th>Stage</th>
                            <th>Last message</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="contact in contacts" :key="contact.id">
                            <td><input type="checkbox" :checked="selectedContactIds.includes(contact.id)" @change="toggleContact(contact.id)" /></td>
                            <td>
                                <div class="contact-person-cell">
                                    <span class="avatar small">{{ initials(contact.name || contact.phone || contact.whatsappId) }}</span>
                                    <div>
                                        <strong>{{ contact.name || 'Unnamed' }}</strong>
                                        <small>{{ contact.followUpAt ? `Follow-up ${shortDate(contact.followUpAt)}` : 'No follow-up set' }}</small>
                                    </div>
                                </div>
                            </td>
                            <td>{{ contact.phone }}</td>
                            <td>{{ contact.whatsappId }}</td>
                            <td>
                                <div class="table-chip-row">
                                    <span v-for="tag in contact.tags || []" :key="`${contact.id}-${tag}`" class="chip">{{ tag }}</span>
                                    <span v-if="!(contact.tags || []).length" class="muted-value">No tags</span>
                                </div>
                            </td>
                            <td><span class="chip neutral">{{ contact.source || 'manual' }}</span></td>
                            <td><span class="chip">{{ contact.leadStage || 'New' }}</span></td>
                            <td>{{ shortDate(contact.lastMessageAt) || 'No messages' }}</td>
                            <td>
                                <div class="row-actions">
                                    <button type="button" class="text-btn icon-text-btn" @click="editContact(contact)">
                                        <Icon name="edit" />
                                        <span>Edit</span>
                                    </button>
                                    <button type="button" class="text-btn icon-text-btn" @click="startChatForContact(contact)">
                                        <Icon name="chat" />
                                        <span>Chat</span>
                                    </button>
                                    <button type="button" class="text-btn icon-text-btn danger-text" @click="removeContact(contact)">
                                        <Icon name="trash" />
                                        <span>Delete</span>
                                    </button>
                                </div>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>

        <section v-if="activeTab === 'campaigns'" class="panel campaigns-grid campaign-workspace">
            <form class="campaign-builder professional-surface campaign-control-panel" @submit.prevent="createCampaign">
                <div class="campaign-hero">
                    <div class="campaign-hero-copy">
                        <p class="eyebrow inline"><Icon name="calendar" /> Campaign Manager</p>
                        <h2>Campaign Control Center</h2>
                        <div class="campaign-hero-metrics" aria-label="Campaign readiness summary">
                            <span><strong>{{ campaignSelectedContacts.length }}</strong> selected</span>
                            <span><strong>{{ campaignReadyRecipientCount }}</strong> ready</span>
                            <span><strong>{{ campaignLaunchLabel }}</strong> launch</span>
                        </div>
                    </div>
                    <div :class="['readiness-card', { ready: canCreateCampaign, blocked: !canCreateCampaign && campaignSelectedContacts.length }]">
                        <span class="readiness-icon">
                            <Icon :name="canCreateCampaign ? 'check' : 'alert'" />
                        </span>
                        <span>Readiness</span>
                        <strong>{{ campaignReadinessLabel }}</strong>
                    </div>
                </div>

                <div class="campaign-insights">
                    <article v-for="card in campaignAudienceCards" :key="card.label" :class="card.tone">
                        <span>{{ card.label }}</span>
                        <strong>{{ card.value }}</strong>
                    </article>
                </div>

                <div v-if="campaignWarnings.length" class="warning-list">
                    <p v-for="warning in campaignWarnings" :key="warning">
                        <Icon name="alert" />
                        <span>{{ warning }}</span>
                    </p>
                </div>

                <section class="campaign-workflow-section campaign-setup-section">
                    <div class="campaign-section-head">
                        <span class="campaign-section-index">01</span>
                        <div>
                            <h3>Campaign Setup</h3>
                            <p>{{ campaignDeliveryTitle }}</p>
                        </div>
                    </div>

                    <div :class="['campaign-delivery-panel', { immediate: campaignStartsImmediately }]">
                        <Icon :name="isTemplateCampaign ? 'templates' : 'message'" />
                        <span>
                            <strong>{{ campaignDeliveryTitle }}</strong>
                            <small>{{ campaignDeliveryDetail }}</small>
                        </span>
                        <em>{{ campaignLaunchLabel }}</em>
                    </div>

                    <div class="form-grid campaign-fields">
                        <label class="span-2">
                            <span>Campaign name</span>
                            <input v-model="campaignForm.name" type="text" placeholder="September follow-up - pricing leads" />
                        </label>
                        <label class="span-2">
                            <span>Campaign type</span>
                            <div class="campaign-mode-toggle" role="group" aria-label="Campaign type">
                                <button
                                    v-for="mode in campaignModeOptions"
                                    :key="mode.id"
                                    type="button"
                                    :class="{ active: campaignForm.mode === mode.id, disabled: mode.disabled }"
                                    :disabled="mode.disabled"
                                    :title="mode.disabled ? comingSoonFeatureMessage : undefined"
                                    @click="setCampaignMode(mode.id)"
                                >
                                    <Icon :name="mode.icon" />
                                    <span>{{ mode.label }}</span>
                                    <em v-if="mode.disabled" class="inline-coming-soon">Coming Soon</em>
                                </button>
                            </div>
                        </label>
                        <label v-if="campaignForm.mode === 'template'" class="span-2">
                            <span>Approved template</span>
                            <select v-model="campaignForm.templateName" @change="setCampaignTemplateFromSelection">
                                <option value="">Choose approved template</option>
                                <option v-for="template in approvedTemplates" :key="template.id" :value="template.name" :data-template-id="template.id" :data-language="template.language">
                                    {{ template.name }} ({{ template.language }})
                                </option>
                            </select>
                        </label>
                        <label v-if="campaignForm.mode === 'template'">
                            <span>Language</span>
                            <input v-model="campaignForm.language" type="text" placeholder="en_US" />
                        </label>
                        <label>
                            <span>Start time</span>
                            <input v-model="campaignForm.startAt" type="datetime-local" />
                        </label>
                        <label>
                            <span>Pacing</span>
                            <input v-model.number="campaignForm.intervalSeconds" type="number" min="2" max="86400" step="1" />
                        </label>
                        <label v-if="campaignForm.mode === 'template'">
                            <span>Variables</span>
                            <input v-model="campaignForm.variablesText" type="text" placeholder="{{name}}, {{phone}}" />
                        </label>
                        <div v-if="selectedCampaignTemplateNeedsHeaderImage" class="template-image-picker span-2">
                            <input ref="campaignTemplateImageInput" type="file" class="hidden" :accept="TEMPLATE_IMAGE_ACCEPT" @change="handleCampaignTemplateImageSelect" />
                            <Icon name="image" />
                            <span>
                                <strong>{{ templateImageLabel(campaignForm.templateHeaderImage || templateDefaultHeaderImage(selectedCampaignTemplate), 'Header image needed') }}</strong>
                                <small :class="{ warning: templateImageSizeError(campaignForm.templateHeaderImage) }">{{ templateImageMetaLabel(campaignForm.templateHeaderImage || templateDefaultHeaderImage(selectedCampaignTemplate)) }}</small>
                            </span>
                            <div class="row-actions">
                                <button type="button" class="secondary-btn icon-btn" title="Choose image" @click="openCampaignTemplateImagePicker">
                                    <Icon name="upload" />
                                </button>
                                <button type="button" class="secondary-btn icon-btn" title="Remove image" :disabled="!campaignForm.templateHeaderImage" @click="clearCampaignTemplateImage">
                                    <Icon name="x" />
                                </button>
                            </div>
                        </div>
                        <label v-if="campaignForm.mode === 'message'" class="span-2">
                            <span>Normal message</span>
                            <textarea v-model="campaignForm.messageBody" rows="4" placeholder="Write the campaign message. You can use {{name}} and {{phone}}."></textarea>
                        </label>
                    </div>

                    <div v-if="campaignForm.mode === 'message'" class="campaign-media-panel">
                        <div class="campaign-pick-header">
                            <span>Attached media</span>
                            <div class="row-actions">
                                <button type="button" class="text-btn icon-text-btn" @click="openCampaignMediaPicker">
                                    <Icon name="paperclip" />
                                    <span>Attach media/file</span>
                                </button>
                                <button type="button" class="text-btn icon-text-btn" :disabled="!campaignForm.mediaFiles.length" @click="clearCampaignMedia">
                                    <Icon name="x" />
                                    <span>Clear media</span>
                                </button>
                            </div>
                        </div>
                        <input ref="campaignMediaInput" type="file" class="hidden" :accept="WHATSAPP_MEDIA_ACCEPT" multiple @change="handleCampaignMediaSelect" />
                        <div v-if="!campaignForm.mediaFiles.length" class="campaign-media-empty">
                            <Icon name="paperclip" />
                            <span>Images up to 5 MB, MP4/3GP videos up to 16 MB, documents up to 100 MB</span>
                        </div>
                        <div v-else class="campaign-media-list">
                            <div v-for="file in campaignForm.mediaFiles" :key="file.path" class="campaign-media-row">
                                <Icon :name="campaignMediaIcon(file)" />
                                <span>
                                    <strong>{{ file.name }}</strong>
                                    <small :class="{ warning: campaignMediaSizeError(file) }">{{ campaignMediaMetaLabel(file) }}</small>
                                </span>
                                <button type="button" class="secondary-btn icon-btn" title="Remove media" @click="removeCampaignMedia(file.path)">
                                    <Icon name="x" />
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                <section class="campaign-workflow-section campaign-preview-section">
                    <div class="campaign-section-head">
                        <span class="campaign-section-index">02</span>
                        <div>
                            <h3>Message Preview</h3>
                            <p>{{ campaignContentStatus }}</p>
                        </div>
                    </div>

                    <div class="campaign-preview-panel">
                        <div class="campaign-preview-copy">
                            <span>{{ campaignPreviewLabel }}</span>
                            <div class="whatsapp-preview-bubble">
                                <div v-if="campaignForm.mode === 'message' && campaignForm.mediaFiles.length" class="campaign-preview-media">
                                    <span v-for="file in campaignForm.mediaFiles" :key="file.path">
                                        <Icon :name="campaignMediaIcon(file)" />
                                        {{ file.name }}
                                    </span>
                                </div>
                                <p>{{ campaignPreviewText }}</p>
                            </div>
                        </div>
                        <div class="campaign-schedule-facts">
                            <p><span>{{ campaignContentStatusLabel }}</span><strong>{{ campaignContentStatus }}</strong></p>
                            <p><span>{{ campaignContentMetricLabel }}</span><strong>{{ campaignContentMetricValue }}</strong></p>
                            <p><span>Estimated finish</span><strong>{{ campaignEstimatedFinishLabel }}</strong></p>
                            <p><span>Send interval</span><strong>{{ campaignPacingLabel }}</strong></p>
                        </div>
                    </div>
                </section>

                <section class="campaign-workflow-section campaign-audience-section">
                    <div class="campaign-section-head campaign-section-head-actions">
                        <span class="campaign-section-index">03</span>
                        <div>
                            <h3>Audience</h3>
                            <p>{{ campaignReadyRecipientCount }} ready recipient{{ campaignReadyRecipientCount === 1 ? '' : 's' }}</p>
                        </div>
                        <div class="row-actions">
                            <button type="button" class="text-btn icon-text-btn" :disabled="!selectedContactIds.length" @click="useSelectedContactsForCampaign">
                                <Icon name="contacts" />
                                <span>Use selected</span>
                            </button>
                            <button type="button" class="text-btn icon-text-btn" :disabled="!campaignContactPool.length" @click="selectValidCampaignContacts">
                                <Icon name="check" />
                                <span>All numbers</span>
                            </button>
                            <button type="button" class="text-btn icon-text-btn" :disabled="!campaignHasAudienceInput" @click="clearCampaignContacts">
                                <Icon name="x" />
                                <span>Clear</span>
                            </button>
                        </div>
                    </div>

                    <input ref="campaignImportInput" type="file" accept=".csv,.xlsx,.xls" class="hidden" @change="handleCampaignImportSelect" />
                    <div class="campaign-audience-tools">
                        <section class="campaign-source-panel">
                            <div class="campaign-source-head">
                                <Icon name="spreadsheet" />
                                <span>
                                    <strong>Spreadsheet Import</strong>
                                    <small>{{ campaignImportFileName || 'CSV, XLS, or XLSX audience file' }}</small>
                                </span>
                            </div>
                            <div
                                :class="['campaign-import-zone', { dragging: campaignImportDragging, loaded: campaignImportRows.length }]"
                                role="button"
                                tabindex="0"
                                @click="openCampaignImportPicker"
                                @keydown.enter.prevent="openCampaignImportPicker"
                                @keydown.space.prevent="openCampaignImportPicker"
                                @dragover.prevent="campaignImportDragging = true"
                                @dragleave.prevent="campaignImportDragging = false"
                                @drop.prevent="handleCampaignImportDrop"
                            >
                                <Icon name="spreadsheet" />
                                <span>
                                    <strong>{{ campaignImportFileName || 'Drop Excel phone list' }}</strong>
                                    <small>{{ campaignImportStatus }}</small>
                                </span>
                                <button v-if="campaignImportRows.length" type="button" class="secondary-btn icon-btn" title="Clear imported file" @click.stop="clearCampaignImport">
                                    <Icon name="x" />
                                </button>
                            </div>

                            <div v-if="campaignImportRows.length" class="campaign-range-panel">
                                <label>
                                    <span>Start row</span>
                                    <input v-model.number="campaignImportRangeStart" type="number" min="1" :max="campaignImportRows.length" @change="normalizeCampaignImportRange" />
                                </label>
                                <label>
                                    <span>End row</span>
                                    <input v-model.number="campaignImportRangeEnd" type="number" min="1" :max="campaignImportRows.length" @change="normalizeCampaignImportRange" />
                                </label>
                                <div class="campaign-range-count">
                                    <span>{{ isNormalMessageCampaign ? 'Valid numbers' : 'Will send' }}</span>
                                    <strong>{{ campaignImportSelectedContacts.length }}</strong>
                                    <small>number{{ campaignImportSelectedContacts.length === 1 ? '' : 's' }}</small>
                                </div>
                            </div>

                            <div v-if="campaignImportRows.length" class="campaign-import-preview">
                                <div class="campaign-import-preview-head">
                                    <span>Imported range</span>
                                    <small>{{ campaignImportRows.length }} detected</small>
                                </div>
                                <div v-if="!campaignImportSelectedContacts.length" class="empty-state compact">No valid numbers in selected range.</div>
                                <div v-else class="campaign-import-preview-list">
                                    <div v-for="row in campaignImportPreviewRows" :key="`${row.rowNumber}-${row.phone}`" class="campaign-import-preview-row">
                                        <span>{{ row.rowNumber }}</span>
                                        <strong>{{ row.phone }}</strong>
                                        <small>{{ row.name || 'Unnamed' }}</small>
                                    </div>
                                </div>
                                <p v-if="campaignImportPreviewOverflow" class="campaign-import-overflow">
                                    +{{ campaignImportPreviewOverflow }} more in range
                                </p>
                            </div>
                        </section>

                        <section class="campaign-source-panel manual-audience-panel">
                            <div class="campaign-source-head">
                                <Icon name="phone" />
                                <span>
                                    <strong>Type phone numbers</strong>
                                    <small>Paste one number per line, comma-separated numbers, or name + phone.</small>
                                </span>
                                <button v-if="campaignManualAudience.text.trim()" type="button" class="secondary-btn icon-btn" title="Clear typed numbers" @click="clearCampaignManualNumbers">
                                    <Icon name="x" />
                                </button>
                            </div>
                            <textarea
                                ref="campaignManualAudienceInput"
                                v-model="campaignManualAudience.text"
                                class="manual-phone-input"
                                rows="7"
                                :placeholder="'201001234567\n+966501234567\nSara, +971501234567'"
                            ></textarea>
                            <div class="manual-audience-options">
                                <label>
                                    <span>Lead stage</span>
                                    <select v-model="campaignManualAudience.leadStage">
                                        <option v-for="stage in leadStages" :key="stage" :value="stage">{{ stage }}</option>
                                    </select>
                                </label>
                            </div>
                            <p :class="['manual-audience-status', { success: campaignManualSelectedContacts.length, warning: campaignManualInvalidCount || campaignManualDuplicateCount }]">
                                {{ campaignManualStatus }}
                            </p>

                            <div v-if="campaignManualSelectedContacts.length" class="campaign-import-preview manual-audience-preview">
                                <div class="campaign-import-preview-head">
                                    <span>Typed numbers</span>
                                    <small>{{ campaignManualSelectedContacts.length }} ready</small>
                                </div>
                                <div class="campaign-import-preview-list">
                                    <div v-for="row in campaignManualPreviewRows" :key="`manual-${row.rowNumber}-${row.phone}`" class="campaign-import-preview-row">
                                        <span>{{ row.rowNumber }}</span>
                                        <strong>{{ row.phone }}</strong>
                                        <small>{{ row.name || 'Unnamed' }}</small>
                                    </div>
                                </div>
                                <p v-if="campaignManualPreviewOverflow" class="campaign-import-overflow">
                                    +{{ campaignManualPreviewOverflow }} more typed
                                </p>
                            </div>
                        </section>
                    </div>

                    <div class="campaign-contact-picker">
                        <div class="campaign-saved-contact-head">
                            <span>Saved CRM Contacts</span>
                            <small>{{ filteredCampaignContacts.length }} shown</small>
                        </div>
                        <input v-model="campaignContactSearch" type="search" placeholder="Search recipients by name, phone, tag, or stage" />
                        <div v-if="!campaignContactPool.length" class="empty-state compact">No contacts available.</div>
                        <div v-else-if="!filteredCampaignContacts.length" class="empty-state compact">No matching recipients.</div>
                        <div v-else class="campaign-contact-list">
                            <label v-for="contact in filteredCampaignContacts" :key="contact.id" class="campaign-contact-row">
                                <input v-model="campaignForm.contactIds" type="checkbox" :value="contact.id" />
                                <span>
                                    <strong>{{ contact.name || contact.phone || 'Unnamed' }}</strong>
                                    <small>{{ contact.phone || contact.whatsappId || 'No phone' }}</small>
                                </span>
                                <span class="recipient-meta">
                                    <em class="chip">{{ contact.leadStage || 'New' }}</em>
                                </span>
                            </label>
                        </div>
                    </div>
                </section>

                <section class="campaign-workflow-section campaign-review-section">
                    <div class="campaign-section-head">
                        <span class="campaign-section-index">04</span>
                        <div>
                            <h3>Review Campaign</h3>
                            <p>{{ campaignSubmitHint }}</p>
                        </div>
                    </div>

                    <div class="campaign-review-panel">
                        <div class="campaign-review-summary">
                            <article v-for="item in campaignReviewItems" :key="item.label">
                                <span>{{ item.label }}</span>
                                <strong>{{ item.value }}</strong>
                                <small>{{ item.detail }}</small>
                            </article>
                        </div>
                        <div class="launch-checklist campaign-launch-checklist">
                            <h3>Launch checklist</h3>
                            <p v-for="item in campaignChecklist" :key="item.label" :class="{ done: item.done }">
                                <Icon :name="item.done ? 'check' : 'alert'" />
                                <span>{{ item.label }}</span>
                            </p>
                        </div>
                    </div>
                </section>

                <div class="campaign-submit-wrap">
                    <button type="submit" class="primary-btn action-btn campaign-submit" :disabled="!canSubmitCampaignForm">
                        <Icon :name="creatingCampaign ? 'spinner' : campaignSubmitIcon" :spin="creatingCampaign" />
                        <span>{{ campaignSubmitLabel }}</span>
                    </button>
                    <small>{{ campaignSubmitHint }}</small>
                </div>
            </form>

            <div class="campaign-history professional-surface scheduled-campaigns-panel campaign-queue-panel">
                <div class="section-toolbar tight campaign-history-header scheduled-campaigns-header">
                    <div class="scheduled-header-copy">
                        <p class="eyebrow inline"><Icon name="clock" /> Scheduled Campaigns</p>
                        <h2>Delivery Queue</h2>
                        <p>{{ scheduledCampaigns.length }} active campaign{{ scheduledCampaigns.length === 1 ? '' : 's' }} - {{ scheduledCampaignRecipientCount }} pending send{{ scheduledCampaignRecipientCount === 1 ? '' : 's' }}</p>
                    </div>
                    <div class="scheduled-header-actions">
                        <span :class="['queue-health-pill', { active: scheduledCampaigns.length }]">
                            <span class="queue-health-dot"></span>
                            <strong>{{ scheduledCampaigns.length ? 'Active' : 'Idle' }}</strong>
                        </span>
                        <button type="button" class="secondary-btn icon-btn" title="Refresh campaigns" @click="loadCampaigns">
                            <Icon name="refresh" />
                        </button>
                    </div>
                </div>

                <div class="campaign-queue-overview">
                    <article class="primary">
                        <span class="queue-stat-icon"><Icon name="calendar" /></span>
                        <span class="queue-stat-label">Queued campaigns</span>
                        <strong>{{ scheduledCampaigns.length }}</strong>
                        <small>{{ runningCampaignCount }} running now</small>
                    </article>
                    <article>
                        <span class="queue-stat-icon"><Icon name="contacts" /></span>
                        <span class="queue-stat-label">Waiting recipients</span>
                        <strong>{{ scheduledCampaignRecipientCount }}</strong>
                        <small>Scheduled or sending</small>
                    </article>
                    <article>
                        <span class="queue-stat-icon"><Icon name="clock" /></span>
                        <span class="queue-stat-label">Next send</span>
                        <strong>{{ nextScheduledCampaignTimeLabel }}</strong>
                        <small>{{ nextScheduledCampaignName }}</small>
                    </article>
                </div>

                <div v-if="!scheduledCampaigns.length" class="empty-state tall scheduled-empty">
                    <Icon name="calendar" />
                    <strong>No scheduled campaigns in queue</strong>
                    <small>Schedule a campaign from the builder to track upcoming sends here.</small>
                </div>
                <div v-else class="scheduled-campaign-list">
                    <article v-for="campaign in scheduledCampaigns" :key="campaign.id" :class="['scheduled-campaign-card', campaignStatusClass(campaign)]">
                        <div class="scheduled-card-header">
                            <div class="scheduled-card-main">
                                <span class="scheduled-card-icon">
                                    <Icon :name="campaign.status === 'running' ? 'radio' : 'calendar'" />
                                </span>
                                <div class="scheduled-card-copy">
                                    <div class="scheduled-card-title-row">
                                        <h3>{{ campaign.name }}</h3>
                                    </div>
                                    <div class="scheduled-card-subline">
                                        <span :class="['chip', campaignStatusClass(campaign)]">{{ campaignStatusLabel(campaign) }}</span>
                                        <p>{{ campaignContentSummary(campaign) }}</p>
                                        <small v-if="campaignWaitingReason(campaign)" class="campaign-delivery-reason">{{ campaignWaitingReason(campaign) }}</small>
                                    </div>
                                </div>
                            </div>
                            <div class="campaign-row-controls">
                                <button
                                    type="button"
                                    class="secondary-btn icon-btn campaign-remove-btn"
                                    title="Remove campaign"
                                    :disabled="campaignRemovingId === campaign.id"
                                    @click="removeCampaign(campaign)"
                                >
                                    <Icon :name="campaignRemovingId === campaign.id ? 'spinner' : 'trash'" :spin="campaignRemovingId === campaign.id" />
                                </button>
                            </div>
                        </div>
                        <div class="scheduled-card-timeline">
                            <p>
                                <span>Next send</span>
                                <strong>{{ nextCampaignLabel(campaign) }}</strong>
                                <small>Starts {{ shortDate(campaign.startAt) || 'now' }}</small>
                            </p>
                            <p>
                                <span>Pacing</span>
                                <strong>{{ formatInterval(campaign.intervalSeconds) }}</strong>
                                <small>{{ campaignPendingCount(campaign) }} waiting</small>
                            </p>
                        </div>
                        <div class="scheduled-card-progress-head">
                            <span>Progress</span>
                            <strong>{{ campaignProgress(campaign) }}%</strong>
                        </div>
                        <div class="campaign-progress">
                            <span :style="{ width: `${campaignProgress(campaign)}%` }"></span>
                        </div>
                        <div class="campaign-stats scheduled-card-metrics">
                            <p><span>Total</span><strong>{{ campaign.totals?.total || 0 }}</strong></p>
                            <p><span>Pending</span><strong>{{ campaignPendingCount(campaign) }}</strong></p>
                            <p><span>API accepted</span><strong>{{ campaignAcceptedCount(campaign) }}</strong></p>
                            <p><span>Confirmed</span><strong>{{ campaignConfirmedSentCount(campaign) }}</strong></p>
                            <p><span>Delivered/read</span><strong>{{ campaignDeliveredCount(campaign) }}</strong></p>
                            <p><span>Needs retry</span><strong>{{ campaignProblemCount(campaign) }}</strong></p>
                        </div>
                        <div class="row-actions campaign-actions scheduled-card-actions">
                            <button type="button" class="secondary-btn action-btn" :disabled="!canRunCampaign(campaign) || campaignRunBusy(campaign)" @click="runCampaignNow(campaign)">
                                <Icon :name="campaignActionId === campaign.id ? 'spinner' : 'play'" :spin="campaignActionId === campaign.id" />
                                <span>{{ campaignActionId === campaign.id ? 'Running...' : campaignRunLabel(campaign) }}</span>
                            </button>
                            <button type="button" class="danger-btn action-btn" :disabled="!canCancelCampaign(campaign) || campaignStopBusy(campaign)" @click="cancelCampaign(campaign)">
                                <Icon :name="campaignCancelingId === campaign.id ? 'spinner' : 'ban'" :spin="campaignCancelingId === campaign.id" />
                                <span>{{ campaignCancelingId === campaign.id ? 'Stopping...' : 'Stop' }}</span>
                            </button>
                        </div>
                        <details class="campaign-recipients">
                            <summary>
                                <span>Recipients</span>
                                <small>{{ campaignRecipientSummary(campaign) }}</small>
                            </summary>
                            <div v-for="recipient in campaign.recipients" :key="recipient.id" class="campaign-recipient-row">
                                <span>{{ recipient.name || recipient.phone }}</span>
                                <strong :class="['chip', recipient.status]">{{ campaignRecipientStatusLabel(recipient) }}</strong>
                                <small>{{ shortDate(campaignRecipientStatusDate(recipient)) }}</small>
                                <em v-if="campaignRecipientReason(recipient)" :class="{ 'delivery-waiting': isCampaignRecipientWaitingReason(recipient) }">{{ campaignRecipientReason(recipient) }}</em>
                            </div>
                        </details>
                    </article>
                </div>

                <details v-if="campaignArchiveCampaigns.length" class="campaign-archive-block" open>
                    <summary>
                        <span class="campaign-archive-summary-copy">
                            <strong>Finished campaigns</strong>
                            <small>{{ campaignArchiveCampaigns.length }} completed, canceled, or retry campaign{{ campaignArchiveCampaigns.length === 1 ? '' : 's' }}</small>
                        </span>
                        <em>{{ campaignArchiveCampaigns.length }}</em>
                    </summary>
                    <div class="campaign-history-list archive">
                        <article v-for="campaign in campaignArchiveCampaigns" :key="campaign.id" :class="['campaign-row', campaignStatusClass(campaign)]">
                            <div class="campaign-row-top">
                                <div class="campaign-row-title">
                                    <h3>{{ campaign.name }}</h3>
                                    <p>{{ campaignContentSummary(campaign) }} - {{ campaignProgress(campaign) }}% complete</p>
                                </div>
                                <div class="campaign-row-controls">
                                    <span :class="['chip', campaignStatusClass(campaign)]">{{ campaignStatusLabel(campaign) }}</span>
                                    <button
                                        type="button"
                                        class="secondary-btn icon-btn campaign-remove-btn"
                                        title="Remove campaign"
                                        :disabled="campaignRemovingId === campaign.id"
                                        @click="removeCampaign(campaign)"
                                    >
                                        <Icon :name="campaignRemovingId === campaign.id ? 'spinner' : 'trash'" :spin="campaignRemovingId === campaign.id" />
                                    </button>
                                </div>
                            </div>
                            <div class="campaign-progress">
                                <span :style="{ width: `${campaignProgress(campaign)}%` }"></span>
                            </div>
                            <div class="campaign-stats">
                                <p><span>Total</span><strong>{{ campaign.totals?.total || 0 }}</strong></p>
                                <p><span>Pending</span><strong>{{ campaignPendingCount(campaign) }}</strong></p>
                                <p><span>API accepted</span><strong>{{ campaignAcceptedCount(campaign) }}</strong></p>
                                <p><span>Confirmed</span><strong>{{ campaignConfirmedSentCount(campaign) }}</strong></p>
                                <p><span>Delivered/read</span><strong>{{ campaignDeliveredCount(campaign) }}</strong></p>
                                <p><span>Needs retry</span><strong>{{ campaignProblemCount(campaign) }}</strong></p>
                            </div>
                            <div class="campaign-row-facts">
                                <p><span>Starts</span><strong>{{ shortDate(campaign.startAt) || 'Now' }}</strong></p>
                                <p><span>Next send</span><strong>{{ nextCampaignLabel(campaign) }}</strong></p>
                                <p><span>Pacing</span><strong>{{ formatInterval(campaign.intervalSeconds) }}</strong></p>
                            </div>
                            <p v-if="campaignWaitingReason(campaign)" class="campaign-delivery-reason">{{ campaignWaitingReason(campaign) }}</p>
                            <div class="row-actions campaign-actions">
                                <button type="button" class="secondary-btn action-btn" :disabled="!canRunCampaign(campaign) || campaignRunBusy(campaign)" @click="runCampaignNow(campaign)">
                                    <Icon :name="campaignActionId === campaign.id ? 'spinner' : 'play'" :spin="campaignActionId === campaign.id" />
                                    <span>{{ campaignActionId === campaign.id ? 'Running...' : campaignRunLabel(campaign) }}</span>
                                </button>
                                <button type="button" class="danger-btn action-btn" :disabled="!canCancelCampaign(campaign) || campaignStopBusy(campaign)" @click="cancelCampaign(campaign)">
                                    <Icon :name="campaignCancelingId === campaign.id ? 'spinner' : 'ban'" :spin="campaignCancelingId === campaign.id" />
                                    <span>{{ campaignCancelingId === campaign.id ? 'Stopping...' : 'Stop' }}</span>
                                </button>
                            </div>
                            <details class="campaign-recipients">
                                <summary>Recipients - {{ campaignRecipientSummary(campaign) }}</summary>
                                <div v-for="recipient in campaign.recipients" :key="recipient.id" class="campaign-recipient-row">
                                    <span>{{ recipient.name || recipient.phone }}</span>
                                    <strong :class="['chip', recipient.status]">{{ campaignRecipientStatusLabel(recipient) }}</strong>
                                    <small>{{ shortDate(campaignRecipientStatusDate(recipient)) }}</small>
                                    <em v-if="campaignRecipientReason(recipient)" :class="{ 'delivery-waiting': isCampaignRecipientWaitingReason(recipient) }">{{ campaignRecipientReason(recipient) }}</em>
                                </div>
                            </details>
                        </article>
                    </div>
                </details>

                <div v-else-if="campaignRows.length && !scheduledCampaigns.length" class="campaign-archive-empty">
                    All saved campaigns are finished.
                </div>
            </div>
        </section>

        <section v-if="activeTab === 'templates'" :class="['panel', { 'templates-grid': !templatesFeatureDisabled, 'coming-soon-panel': templatesFeatureDisabled }]">
            <div v-if="templatesFeatureDisabled" class="feature-coming-soon-state">
                <div class="coming-soon-illustration" aria-hidden="true">
                    <div class="coming-soon-card primary">
                        <Icon name="templates" />
                        <span></span>
                        <span></span>
                    </div>
                    <div class="coming-soon-card secondary">
                        <Icon name="clock" />
                        <strong>SOON</strong>
                    </div>
                    <div class="coming-soon-progress">
                        <span></span>
                    </div>
                </div>
                <div class="coming-soon-copy">
                    <p class="coming-soon-kicker">Templates</p>
                    <h2>Template Library Coming Soon</h2>
                    <p>{{ comingSoonFeatureMessage }}</p>
                    <small>Saved templates, examples, and editor controls are hidden until this area is ready.</small>
                </div>
            </div>
            <template v-else>
                <div class="template-library professional-surface">
                    <div class="section-toolbar tight">
                        <div>
                            <h2>Template Library</h2>
                            <p>{{ `${approvedTemplates.length} approved - ${draftTemplates.length} drafts` }}</p>
                        </div>
                        <div class="row-actions">
                            <button type="button" class="secondary-btn action-btn" :disabled="syncingTemplates" @click="syncTemplatesFromMeta">
                                <Icon :name="syncingTemplates ? 'spinner' : 'cloud'" :spin="syncingTemplates" />
                                <span>{{ syncingTemplates ? 'Syncing...' : 'Sync Meta' }}</span>
                            </button>
                            <button type="button" class="secondary-btn icon-btn" title="Refresh templates" @click="loadTemplates">
                                <Icon name="refresh" />
                            </button>
                        </div>
                    </div>

                    <div class="template-library-alert">
                        <Icon name="check" />
                        <span>
                            <strong>{{ approvedTemplates.length }} approved template{{ approvedTemplates.length === 1 ? '' : 's' }} ready</strong>
                            <small>{{ filteredTemplates.length }} visible - {{ templateLanguageCount }} language{{ templateLanguageCount === 1 ? '' : 's' }}</small>
                        </span>
                    </div>

                    <div class="template-stats">
                        <article v-for="card in templateStatsCards" :key="card.label">
                            <span>{{ card.label }}</span>
                            <strong>{{ card.value }}</strong>
                        </article>
                    </div>

                    <input v-model="templateSearch" type="search" placeholder="Search templates by name, language, body, or variable" />

                    <div v-if="!templates.length" class="empty-state">No templates yet.</div>
                    <div v-else-if="!filteredTemplates.length" class="empty-state">No matching templates.</div>
                    <article v-for="template in filteredTemplates" v-else :key="template.id" class="template-row">
                        <div class="template-row-header">
                            <div>
                                <h3>{{ template.name }}</h3>
                                <p>{{ template.body }}</p>
                            </div>
                            <span :class="['chip', template.status]">{{ template.status }}</span>
                        </div>
                        <div class="template-meta">
                            <span>{{ template.language }}</span>
                            <span>{{ template.category }}</span>
                            <span v-if="templateHasImageHeader(template)">Image header</span>
                            <span>{{ templateMetaStateLabel(template) }}</span>
                        </div>
                        <div class="template-variables">
                            <span v-if="!(template.variables || []).length">No variables</span>
                            <span v-for="variable in template.variables" v-else :key="`${template.id}-${variable}`">{{ variable }}</span>
                        </div>
                        <div class="row-actions template-actions">
                            <button type="button" class="text-btn icon-text-btn" @click="editTemplate(template)">
                                <Icon name="edit" />
                                <span>Edit</span>
                            </button>
                            <button type="button" class="text-btn icon-text-btn" :disabled="!isTemplateApproved(template)" @click="useTemplateForCampaign(template)">
                                <Icon name="calendar" />
                                <span>Campaign</span>
                            </button>
                        </div>
                    </article>
                </div>
                <form class="template-form professional-surface" @submit.prevent="saveTemplate">
                    <div class="template-form-header">
                        <div>
                            <h3>{{ templateForm.id ? 'Edit Template' : 'New Template' }}</h3>
                            <p>{{ templateForm.id ? 'Update the local record and keep the Meta approval state clear.' : 'Create a local template record before sending or submitting it to Meta.' }}</p>
                        </div>
                        <button v-if="templateForm.id" type="button" class="secondary-btn icon-btn" title="New template" @click="resetTemplateForm">
                            <Icon name="x" />
                        </button>
                    </div>

                    <fieldset class="feature-control-group">
                    <div class="template-presets">
                        <button v-for="preset in templatePresets" :key="preset.id" type="button" class="text-btn" @click="applyTemplatePreset(preset)">
                            {{ preset.label }}
                        </button>
                    </div>

                    <div class="template-form-guidance">
                        <Icon name="templates" />
                        <span>
                            <strong>{{ templateForm.status === 'approved' ? 'Approved template' : 'Draft template' }}</strong>
                            <small>{{ templateBodyVariableCount }} body variable{{ templateBodyVariableCount === 1 ? '' : 's' }} detected - {{ templateBodyCharacters }} / {{ WHATSAPP_TEMPLATE_BODY_MAX_CHARS }} characters</small>
                        </span>
                    </div>

                    <label>
                        <span>Meta template name</span>
                        <input v-model="templateForm.name" type="text" placeholder="hello_world" />
                    </label>
                    <div class="template-form-row">
                        <label>
                            <span>Language</span>
                            <input v-model="templateForm.language" type="text" placeholder="en_US" />
                        </label>
                        <label>
                            <span>Type</span>
                            <select v-model="templateForm.category">
                                <option value="marketing">Marketing</option>
                                <option value="utility">Utility</option>
                                <option value="authentication">Authentication</option>
                            </select>
                        </label>
                    </div>
                    <div class="template-form-row">
                        <label>
                            <span>Header</span>
                            <select v-model="templateForm.headerType">
                                <option value="none">None</option>
                                <option value="image">Image</option>
                            </select>
                        </label>
                        <div v-if="templateForm.headerType === 'image'" class="template-image-picker">
                            <input ref="templateHeaderImageInput" type="file" class="hidden" :accept="TEMPLATE_IMAGE_ACCEPT" @change="handleTemplateFormHeaderImageSelect" />
                            <Icon name="image" />
                            <span>
                                <strong>{{ templateImageLabel(templateForm.headerImage, 'No default image') }}</strong>
                                <small :class="{ warning: templateImageSizeError(templateForm.headerImage) }">{{ templateImageMetaLabel(templateForm.headerImage) }}</small>
                            </span>
                            <div class="row-actions">
                                <button type="button" class="secondary-btn icon-btn" title="Choose image" @click="openTemplateFormHeaderImagePicker">
                                    <Icon name="upload" />
                                </button>
                                <button type="button" class="secondary-btn icon-btn" title="Remove image" :disabled="!templateForm.headerImage" @click="clearTemplateFormHeaderImage">
                                    <Icon name="x" />
                                </button>
                            </div>
                        </div>
                    </div>
                    <label class="check-row">
                        <input
                            type="checkbox"
                            :checked="templateForm.status === 'approved'"
                            @change="templateForm.status = $event.target.checked ? 'approved' : 'draft'"
                        />
                        <span>Approved in Meta</span>
                    </label>
                    <label>
                        <span>Message body</span>
                        <textarea v-model="templateForm.body" rows="5" placeholder="Hi {{1}}, thanks for your interest."></textarea>
                    </label>
                    <label>
                        <span>Variables</span>
                        <input v-model="templateForm.variablesText" type="text" placeholder="customer_name, phone" />
                    </label>

                    <div v-if="templateFormWarnings.length" class="warning-list compact">
                        <p v-for="warning in templateFormWarnings" :key="warning">
                            <Icon name="alert" />
                            <span>{{ warning }}</span>
                        </p>
                    </div>

                    <div class="template-preview-panel">
                        <span>Preview</span>
                        <div class="whatsapp-preview-bubble">
                            {{ templatePreviewBody }}
                        </div>
                        <p>{{ templateBodyVariableCount }} body variable{{ templateBodyVariableCount === 1 ? '' : 's' }} - {{ normalizedTemplateVariableLabels.length }} value{{ normalizedTemplateVariableLabels.length === 1 ? '' : 's' }} - {{ templateBodyCharacters }} / {{ WHATSAPP_TEMPLATE_BODY_MAX_CHARS }} characters</p>
                    </div>

                    <div class="template-form-actions">
                        <button type="button" class="secondary-btn" @click="resetTemplateForm">Clear</button>
                        <button type="button" class="secondary-btn action-btn" :disabled="submittingTemplate || templateForm.category === 'authentication' || !templateForm.name.trim() || !templateForm.body.trim()" @click="submitTemplateToMeta">
                            <Icon :name="submittingTemplate ? 'spinner' : 'cloud'" :spin="submittingTemplate" />
                            <span>{{ submittingTemplate ? 'Submitting...' : 'Submit to Meta' }}</span>
                        </button>
                        <button type="submit" class="primary-btn">{{ templateForm.id ? 'Update Template' : 'Save Template' }}</button>
                    </div>
                    </fieldset>
                </form>
            </template>
        </section>

        <section v-if="activeTab === 'automation'" :class="['panel', { 'coming-soon-panel': automationFeatureDisabled }]">
            <div v-if="automationFeatureDisabled" class="feature-coming-soon-state">
                <div class="coming-soon-illustration automation" aria-hidden="true">
                    <div class="coming-soon-card primary">
                        <Icon name="automation" />
                        <span></span>
                        <span></span>
                    </div>
                    <div class="coming-soon-card secondary">
                        <Icon name="clock" />
                        <strong>SOON</strong>
                    </div>
                    <div class="coming-soon-progress">
                        <span></span>
                    </div>
                </div>
                <div class="coming-soon-copy">
                    <p class="coming-soon-kicker">Automation</p>
                    <h2>Automation Rules Coming Soon</h2>
                    <p>{{ comingSoonFeatureMessage }}</p>
                    <small>Rule names, reply bodies, and controls are hidden until automatic replies are ready.</small>
                </div>
            </div>
            <template v-else>
                <div class="section-toolbar">
                    <div>
                        <h2>Automation Rules</h2>
                        <p>Rules run only for inbound webhook messages in Cloud API mode.</p>
                    </div>
                    <button type="button" class="primary-btn" @click="saveAutomationRules">
                        Save Rules
                    </button>
                </div>
                <fieldset class="automation-list feature-control-group">
                    <article v-for="rule in automationRules" :key="rule.id" class="automation-row">
                        <label class="switch-row">
                            <input v-model="rule.enabled" type="checkbox" />
                            <span>{{ rule.name }}</span>
                        </label>
                        <textarea v-model="rule.message" rows="2" placeholder="Reply text"></textarea>
                        <div class="automation-options">
                            <input v-if="rule.type === 'keyword'" v-model="rule.keywordsText" type="text" placeholder="Keywords, comma separated" />
                            <input v-if="rule.type === 'away_hours'" v-model.number="rule.startHour" type="number" min="0" max="23" />
                            <input v-if="rule.type === 'away_hours'" v-model.number="rule.endHour" type="number" min="1" max="24" />
                            <input v-model.number="rule.minMinutesBetweenReplies" type="number" min="0" placeholder="Minutes between replies" />
                        </div>
                    </article>
                </fieldset>
            </template>
        </section>

        <section v-if="activeTab === 'analytics'" class="panel">
            <div class="section-toolbar analytics-toolbar">
                <div>
                    <h2>Analytics</h2>
                    <p>Message metrics from saved WhatsApp CRM data.</p>
                </div>
                <div class="date-filters">
                    <input v-model="analyticsFilters.from" type="date" @change="loadAnalytics" />
                    <input v-model="analyticsFilters.to" type="date" @change="loadAnalytics" />
                </div>
            </div>

            <div class="analytics-command-center">
                <article v-for="card in analyticsCards" :key="card.label" :class="['analytics-card', card.tone]">
                    <span class="metric-icon"><Icon :name="card.icon" /></span>
                    <div>
                        <p>{{ card.label }}</p>
                        <strong>{{ card.value }}</strong>
                        <small>{{ card.detail }}</small>
                    </div>
                </article>
            </div>

            <div class="analytics-insight-grid">
                <article v-for="card in analyticsInsightCards" :key="card.label" :class="['analytics-insight-card', card.tone]">
                    <div>
                        <span>{{ card.label }}</span>
                        <strong>{{ card.value }}</strong>
                    </div>
                    <p>{{ card.detail }}</p>
                </article>
            </div>
        </section>

        <section v-if="activeTab === 'limits'" class="panel limits-panel">
            <div class="section-toolbar limits-toolbar">
                <div>
                    <h2>API Limits & Usage</h2>
                    <p>{{ apiLimitParameterCount }} parameters checked across Meta limits, account state, Graph headers, and local usage.</p>
                </div>
                <div class="toolbar-actions">
                    <label class="compact-field">
                        <span>Days</span>
                        <input v-model.number="apiUsageFilters.days" type="number" min="1" max="365" />
                    </label>
                    <button type="button" class="primary-btn action-btn" :disabled="loadingApiUsage" @click="refreshApiUsage">
                        <Icon :name="loadingApiUsage ? 'spinner' : 'refresh'" :spin="loadingApiUsage" />
                        <span>{{ loadingApiUsage ? 'Refreshing...' : 'Refresh Meta' }}</span>
                    </button>
                </div>
            </div>

            <div v-if="loadingApiUsage && !apiUsage" class="empty-state tall">Loading API usage...</div>
            <template v-else>
                <div v-if="apiUsage?.status === 'error'" class="limited-banner">
                    {{ apiUsage.error || 'API usage is unavailable.' }}
                </div>
                <div v-if="apiUsage?.status === 'partial'" class="window-warning">
                    {{ apiUsage.error || 'Some Meta usage fields were unavailable.' }}
                </div>

                <div class="limit-health-strip">
                    <article v-for="card in apiLimitHealthCards" :key="card.label" :class="['limit-health-card', card.tone]">
                        <span>{{ card.label }}</span>
                        <strong>{{ card.value }}</strong>
                        <small>{{ card.detail }}</small>
                    </article>
                </div>

                <div class="limits-grid limit-overview-grid">
                    <article v-for="card in apiLimitCards" :key="card.label" :class="['analytics-card', 'limit-card', card.tone]">
                        <span>{{ card.label }}</span>
                        <strong>{{ card.value }}</strong>
                        <small v-if="card.detail">{{ card.detail }}</small>
                    </article>
                </div>

                <div class="usage-columns">
                    <section class="usage-panel">
                        <div class="section-toolbar tight">
                            <div>
                                <h3>Local Usage</h3>
                                <p>{{ apiUsage?.days || apiUsageFilters.days }} day window</p>
                            </div>
                        </div>
                        <div class="usage-row" v-for="card in localUsageCards" :key="card.label">
                            <span>{{ card.label }}</span>
                            <strong>{{ card.value }}</strong>
                        </div>
                    </section>

                    <section class="usage-panel">
                        <div class="section-toolbar tight">
                            <div>
                                <h3>Meta Analytics</h3>
                                <p>{{ shortDate(apiUsage?.checkedAt) || 'Not checked' }}</p>
                            </div>
                        </div>
                        <div class="usage-row" v-for="card in remoteUsageCards" :key="card.label">
                            <span>{{ card.label }}</span>
                            <strong>{{ card.value }}</strong>
                        </div>
                    </section>

                    <section class="usage-panel">
                        <div class="section-toolbar tight">
                            <div>
                                <h3>Graph Usage</h3>
                                <p>{{ apiUsage?.graphUsage?.hasHeaders ? 'Header data returned' : 'No header data' }}</p>
                            </div>
                        </div>
                        <div v-if="!graphUsageRows.length" class="empty-state compact">No Graph usage headers returned.</div>
                        <div class="usage-row" v-for="row in graphUsageRows" :key="row.key || row.label">
                            <span>{{ row.label }}</span>
                            <strong>{{ row.value }}</strong>
                        </div>
                    </section>
                </div>

                <div class="limit-parameter-sections">
                    <section v-for="section in apiLimitParameterSections" :key="section.title" class="usage-panel limit-parameter-panel">
                        <div class="section-toolbar tight">
                            <div>
                                <h3>{{ section.title }}</h3>
                                <p>{{ section.rows.length }} parameter{{ section.rows.length === 1 ? '' : 's' }}</p>
                            </div>
                        </div>
                        <div class="parameter-row" v-for="row in section.rows" :key="row.key">
                            <span>{{ row.label }}</span>
                            <strong>{{ row.value }}</strong>
                        </div>
                    </section>
                </div>

                <section v-if="apiUsageErrorRows.length" class="usage-panel usage-errors">
                    <div class="section-toolbar tight">
                        <div>
                            <h3>Meta Request Errors</h3>
                            <p>{{ apiUsageErrorRows.length }} failed request{{ apiUsageErrorRows.length === 1 ? '' : 's' }}</p>
                        </div>
                    </div>
                    <div class="usage-row" v-for="row in apiUsageErrorRows" :key="`${row.label}-${row.status}-${row.error}`">
                        <span>{{ row.label }}{{ row.status ? ` (${row.status})` : '' }}</span>
                        <strong>{{ row.error || 'Unavailable' }}</strong>
                    </div>
                </section>
            </template>
        </section>
        </main>
    </div>
</template>

<script setup>
import { computed, h, isRef, nextTick, onMounted, onUnmounted, reactive, ref, toRaw, unref, watch } from "vue";
import * as XLSX from "xlsx";
import { getTrialContext } from "../services/trialUsageService";

const iconPaths = {
    message: ["M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"],
    radio: ["M4.9 19.1a10 10 0 0 1 0-14.2", "M7.8 16.2a6 6 0 0 1 0-8.4", "M10.6 13.4a2 2 0 0 1 0-2.8", "M13 12h7", "M20 12l-3-3", "M20 12l-3 3"],
    bell: ["M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8", "M13.7 21a2 2 0 0 1-3.4 0"],
    plug: ["M12 22v-5", "M9 8V2", "M15 8V2", "M6 8h12v4a6 6 0 0 1-12 0z"],
    inbox: ["M22 12h-6l-2 3h-4l-2-3H2", "M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"],
    contacts: ["M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8", "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
    templates: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M8 13h8", "M8 17h5"],
    automation: ["M13 2L3 14h8l-1 8 11-14h-8z"],
    analytics: ["M3 3v18h18", "M7 15l4-4 3 3 5-7"],
    gauge: ["M12 14l3-3", "M3.3 19a10 10 0 1 1 17.4 0", "M7 19h10"],
    calendar: ["M8 2v4", "M16 2v4", "M3 10h18", "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"],
    play: ["M5 3l14 9-14 9V3z"],
    ban: ["M4.9 4.9l14.2 14.2", "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0"],
    clock: ["M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0", "M12 6v6l4 2"],
    check: ["M20 6L9 17l-5-5"],
    alert: ["M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", "M12 9v4", "M12 17h.01"],
    "folder-open": ["M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v2", "M3 7v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2l1-8H7l-2 8"],
    send: ["M22 2L11 13", "M22 2l-7 20-4-9-9-4z"],
    cloud: ["M17.5 19H7a5 5 0 1 1 1.1-9.9A7 7 0 0 1 21 12.5 4.5 4.5 0 0 1 17.5 19z"],
    link: ["M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1", "M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1"],
    "external-link": ["M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6", "M15 3h6v6", "M10 14L21 3"],
    copy: ["M8 8h12v12H8z", "M4 16H3a1 1 0 0 1-1-1V4a2 2 0 0 1 2-2h11a1 1 0 0 1 1 1v1"],
    "user-circle": ["M18 20a6 6 0 0 0-12 0", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8", "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0"],
    camera: ["M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z", "M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8"],
    phone: ["M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.4 2.8a2 2 0 0 1-.6 1.8L7.7 9.5a16 16 0 0 0 6.8 6.8l1.2-1.2a2 2 0 0 1 1.8-.6l2.8.4a2 2 0 0 1 1.7 2z"],
    spinner: ["M21 12a9 9 0 0 1-9 9", "M12 3a9 9 0 0 1 9 9"],
    circle: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8"],
    refresh: ["M21 12a9 9 0 0 1-15.5 6.2L3 16", "M3 16v5h5", "M3 12a9 9 0 0 1 15.5-6.2L21 8", "M21 8V3h-5"],
    image: ["M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z", "M8.5 11.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4", "M21 15l-5-5L5 21"],
    video: ["M23 7l-7 5 7 5V7z", "M14 5H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"],
    audio: ["M11 5L6 9H2v6h4l5 4z", "M15.5 8.5a5 5 0 0 1 0 7", "M19 5a9 9 0 0 1 0 14"],
    "volume-2": ["M11 5L6 9H2v6h4l5 4V5z", "M15.5 8.5a5 5 0 0 1 0 7", "M19 5a9 9 0 0 1 0 14"],
    "volume-x": ["M11 5L6 9H2v6h4l5 4V5z", "M22 9l-6 6", "M16 9l6 6"],
    file: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6"],
    sticker: ["M20 13V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8", "M14 21v-6a2 2 0 0 1 2-2h6", "M14 21l8-8"],
    paperclip: ["M21.4 11.6l-8.5 8.5a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 1 1-2.8-2.8l8.5-8.5"],
    upload: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M17 8l-5-5-5 5", "M12 3v12"],
    download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"],
    spreadsheet: ["M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z", "M3 9h18", "M3 15h18", "M9 3v18", "M15 3v18"],
    trash: ["M3 6h18", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2", "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6", "M10 11v6", "M14 11v6"],
    edit: ["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"],
    chat: ["M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 17 0z"],
    "panel-left-close": ["M3 5h18v14H3z", "M9 5v14", "M16 9l-3 3 3 3"],
    "panel-left-open": ["M3 5h18v14H3z", "M9 5v14", "M13 9l3 3-3 3"],
    x: ["M18 6L6 18", "M6 6l12 12"],
    smile: ["M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0", "M8 14s1.5 2 4 2 4-2 4-2", "M9 9h.01", "M15 9h.01"],
};

const Icon = {
    name: "Icon",
    props: {
        name: { type: String, default: "circle" },
        spin: { type: Boolean, default: false },
        size: { type: [Number, String], default: 18 },
    },
    setup(props) {
        return () => h("svg", {
            class: ["app-icon", { "app-icon-spin": props.spin }],
            width: props.size,
            height: props.size,
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            "stroke-width": "2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "aria-hidden": "true",
            focusable: "false",
        }, (iconPaths[props.name] || iconPaths.circle).map((d) => h("path", { d })));
    },
};

const tabs = [
    { id: "setup", label: "Setup", icon: "plug" },
    { id: "inbox", label: "Inbox", icon: "inbox" },
    { id: "contacts", label: "Contacts", icon: "contacts" },
    { id: "campaigns", label: "Campaigns", icon: "calendar" },
    { id: "templates", label: "Templates", icon: "templates" },
    { id: "automation", label: "Automation", icon: "automation" },
    { id: "analytics", label: "Analytics", icon: "analytics" },
    { id: "limits", label: "Limits", icon: "gauge" },
];
const whatsappCrmFeatureFlags = Object.freeze({
    templates: true,
    automation: false,
});
const comingSoonFeatureMessage = "Reserved for the next client release while approval workflow, safeguards, and audit controls are finalized.";
const templatesFeatureDisabled = !whatsappCrmFeatureFlags.templates;
const automationFeatureDisabled = !whatsappCrmFeatureFlags.automation;
const defaultCampaignMode = templatesFeatureDisabled ? "message" : "template";
const CUSTOMER_SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
const NORMAL_MESSAGE_WINDOW_CLOSED_MESSAGE = "Use an approved template first. Normal WhatsApp messages work only within 24 hours of the customer's last message.";
const WHATSAPP_TEMPLATE_BODY_MAX_CHARS = 1024;
const templateLanguageAliases = new Map([
    ["english", "en_US"],
    ["english_us", "en_US"],
    ["english_usa", "en_US"],
    ["english_united_states", "en_US"],
    ["en_us", "en_US"],
    ["english_uk", "en_GB"],
    ["english_gb", "en_GB"],
    ["english_united_kingdom", "en_GB"],
    ["en_gb", "en_GB"],
    ["arabic", "ar"],
    ["malay", "ms"],
    ["bahasa_melayu", "ms"],
    ["indonesian", "id"],
    ["spanish", "es"],
    ["french", "fr"],
    ["german", "de"],
    ["portuguese", "pt_BR"],
    ["portuguese_brazil", "pt_BR"],
    ["hindi", "hi"],
    ["turkish", "tr"],
    ["russian", "ru"],
    ["chinese_simplified", "zh_CN"],
    ["chinese_traditional", "zh_TW"],
]);

function isComingSoonFeature(featureId) {
    return Boolean(
        (featureId === "templates" && templatesFeatureDisabled) ||
        (featureId === "automation" && automationFeatureDisabled)
    );
}

function setComingSoonNotice(featureName) {
    setNotice(`${featureName} are reserved for the next client release while approval safeguards are finalized.`, "warning");
}

function selectTab(tabId) {
    activeTab.value = tabId;
    if (isComingSoonFeature(tabId)) {
        setComingSoonNotice(tabId === "automation" ? "Automations" : "Templates");
    }
}

const campaignModeOptions = [
    { id: "template", label: "Template", icon: "templates", disabled: templatesFeatureDisabled },
    { id: "message", label: "Normal message", icon: "message" },
];
const tabDetails = {
    setup: {
        title: "Connection Setup",
        subtitle: "Connect Meta Cloud API, webhooks, business profile identity, and test delivery before handing the workspace to a team.",
    },
    inbox: {
        title: "Team Inbox",
        subtitle: "Manage live conversations, assignment, triage, replies, templates, and internal notes.",
    },
    contacts: {
        title: "Contact Database",
        subtitle: "Maintain a clean customer list with stages, tags, follow-ups, imports, exports, and one-click chat handoff.",
    },
    campaigns: {
        title: "Campaign Manager",
        subtitle: "Build campaigns from saved contacts, typed numbers, or spreadsheets with validation and pacing controls.",
    },
    templates: {
        title: "Template Library",
        subtitle: "Sync, review, and prepare approved Meta templates for compliant customer outreach.",
    },
    automation: {
        title: "Automation Rules",
        subtitle: "Prepare controlled auto-replies and safeguards for inbound customer workflows.",
    },
    analytics: {
        title: "CRM Analytics",
        subtitle: "Track inbox load, conversation quality, contact growth, and delivery outcomes from saved CRM data.",
    },
    limits: {
        title: "API Limits",
        subtitle: "Review Meta account health, usage headers, messaging limits, quality signals, and local send volume.",
    },
};
const leadStages = ["New", "Interested", "Follow Up", "Won", "Lost"];
const quickReplies = [
    "Thanks for reaching out. How can we help?",
    "Can you share more details?",
    "Our team will follow up shortly.",
];
const ngrokRegionOptions = [
    { value: "", label: "Auto" },
    { value: "us", label: "US" },
    { value: "eu", label: "EU" },
    { value: "ap", label: "AP" },
    { value: "au", label: "AU" },
    { value: "sa", label: "SA" },
    { value: "jp", label: "JP" },
    { value: "in", label: "IN" },
];
const templatePresets = [
    {
        id: "lead_follow_up",
        label: "Lead follow-up",
        name: "lead_follow_up",
        language: "en_US",
        category: "marketing",
        status: "approved",
        body: "Hi {{1}}, thanks for your interest. Can we follow up today?",
        variables: ["customer_name"],
    },
    {
        id: "appointment_reminder",
        label: "Appointment",
        name: "appointment_reminder",
        language: "en_US",
        category: "utility",
        status: "approved",
        body: "Hi {{1}}, this is a reminder for your appointment. Reply if you need to reschedule.",
        variables: ["customer_name"],
    },
    {
        id: "quote_follow_up",
        label: "Quote follow-up",
        name: "quote_follow_up",
        language: "en_US",
        category: "marketing",
        status: "approved",
        body: "Hi {{1}}, your quote is ready. Reply YES and we will send it here.",
        variables: ["customer_name"],
    },
    {
        id: "support_update",
        label: "Support update",
        name: "support_update",
        language: "en_US",
        category: "utility",
        status: "approved",
        body: "Hi {{1}}, we received your request and will update you soon.",
        variables: ["customer_name"],
    },
];
const emojiOptions = [
    0x1f600, 0x1f642, 0x1f44d, 0x1f64f, 0x2764, 0x1f525,
    0x1f389, 0x1f44b, 0x1f4ac, 0x1f4de, 0x2705, 0x23f3,
].map((code) => String.fromCodePoint(code));
const MAX_REPLY_IMAGE_BYTES = 5 * 1024 * 1024;
const BULK_SEND_DELAY_MS = 2100;
const BULK_ATTACHMENT_DELAY_MS = 650;
const CAMPAIGN_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const CAMPAIGN_VIDEO_MAX_BYTES = 16 * 1024 * 1024;
const CAMPAIGN_DOCUMENT_MAX_BYTES = 100 * 1024 * 1024;
const WHATSAPP_MEDIA_ACCEPT = "image/jpeg,image/png,video/mp4,video/3gpp,application/pdf,application/msword,application/vnd.ms-excel,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip,text/plain,text/csv,.jpg,.jpeg,.png,.mp4,.3gp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip";
const TEMPLATE_IMAGE_ACCEPT = "image/jpeg,image/png,.jpg,.jpeg,.png";
const CAMPAIGN_PHONE_CANDIDATE_REGEX = /(?:\+|00)?[\d\u0660-\u0669\u06f0-\u06f9][\d\u0660-\u0669\u06f0-\u06f9\s().-]{5,}[\d\u0660-\u0669\u06f0-\u06f9]/g;
const META_TEMPLATE_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;

const SIDEBAR_COLLAPSED_STORAGE_KEY = "whatsappCrmSidebarCollapsed";
const NOTIFICATION_SOUND_STORAGE_KEY = "whatsappCrmNotificationSound";

function getInitialSidebarCollapsed() {
    if (typeof window === "undefined") return false;
    try {
        return window.localStorage?.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "true";
    } catch {
        return false;
    }
}

function setSidebarCollapsed(collapsed) {
    isSidebarCollapsed.value = collapsed;
    if (typeof window === "undefined") return;
    try {
        window.localStorage?.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, collapsed ? "true" : "false");
    } catch {
        // Keep the UI responsive even when storage is unavailable.
    }
}

function getInitialNotificationSoundEnabled() {
    if (typeof window === "undefined") return true;
    try {
        return window.localStorage?.getItem(NOTIFICATION_SOUND_STORAGE_KEY) !== "false";
    } catch {
        return true;
    }
}

const isSidebarCollapsed = ref(getInitialSidebarCollapsed());
const notificationSoundEnabled = ref(getInitialNotificationSoundEnabled());
const activeTab = ref("inbox");
const activeTabTitle = computed(() => tabDetails[activeTab.value]?.title || "WhatsApp CRM");
const activeTabSubtitle = computed(() => tabDetails[activeTab.value]?.subtitle || "Operate WhatsApp conversations from one professional workspace.");
const settings = ref(null);
const notice = reactive({ text: "", type: "success" });
const savingSettings = ref(false);
const testingConnection = ref(false);
const sendingTest = ref(false);
const webhookHealth = ref(null);
const checkingWebhook = ref(false);
const sendingWebhookTest = ref(false);
const ngrokTunnel = ref(null);
const savingNgrokTunnel = ref(false);
const startingNgrokTunnel = ref(false);
const stoppingNgrokTunnel = ref(false);
const editingAccountName = ref(false);
const savingAccountName = ref(false);
const syncingTemplates = ref(false);
const submittingTemplate = ref(false);

const cloudForm = reactive({
    apiVersion: "v26.0",
    metaAppId: "",
    wabaId: "",
    phoneNumberId: "",
    accessToken: "",
    appSecret: "",
    webhookVerifyToken: "",
    publicUrl: "",
});
const manualForm = reactive({
    phoneNumber: "",
    defaultMessage: "Hello, I would like to chat with you.",
});
const testMessage = reactive({
    to: "",
    body: "This is a WhatsApp CRM test message.",
});
const webhookTest = reactive({
    phone: "",
    name: "Webhook Test",
    body: "Webhook test message.",
});
const ngrokForm = reactive({
    authtoken: "",
    domain: "",
    region: "",
});
const accountNameForm = reactive({
    name: "",
});
const isQuickChatOpen = ref(false);
const quickChat = reactive({
    phone: "",
    name: "",
    leadStage: "New",
    assignedAgent: "",
    followUpAt: "",
    tagsText: "",
    message: "",
    templateId: "",
    templateName: "",
    templateLanguage: "en_US",
    templateVariablesText: "",
    templateHeaderImage: null,
});
const startingChat = ref(false);

const conversations = ref([]);
const selectedConversationId = ref("");
const selectedConversationIds = ref([]);
const messages = ref([]);
const notes = ref([]);
const composer = ref("");
const bulkMessage = ref("");
const bulkMediaFiles = ref([]);
const noteText = ref("");
const composerInputRef = ref(null);
const templateSendSelectRef = ref(null);
const templateSendHeaderImageInput = ref(null);
const quickChatTemplateImageInput = ref(null);
const bulkMediaInput = ref(null);
const replyMediaInput = ref(null);
const profilePhotoInput = ref(null);
const templateHeaderImageInput = ref(null);
const accountNameInput = ref(null);
const replyMedia = ref(null);
const replyMediaPreviewUrl = ref("");
const emojiPickerOpen = ref(false);
const loadingConversations = ref(false);
const loadingMessages = ref(false);
const sendingMessage = ref(false);
const sendingTemplate = ref(false);
const bulkSending = ref(false);
const deletingConversations = ref(false);
const bulkSendProgress = reactive({
    sent: 0,
    failed: 0,
    total: 0,
});
const updatingProfilePicture = ref(false);
const mediaErrors = reactive({});
const conversationFilters = reactive({
    search: "",
    status: "all",
    unreadOnly: false,
    assignedAgent: "",
    tag: "",
    leadStage: "all",
});
const conversationPatch = reactive({
    assignedAgent: "",
    tagsText: "",
    leadStage: "New",
    followUpAt: "",
});
const templateSend = reactive({
    templateId: "",
    templateName: "",
    language: "en_US",
    variablesText: "",
    headerImage: null,
});

const contacts = ref([]);
const allContacts = ref([]);
const selectedContactIds = ref([]);
const contactImportInput = ref(null);
const contactFilters = reactive({
    search: "",
    leadStage: "all",
    tag: "",
});
const contactForm = reactive({
    id: "",
    name: "",
    phone: "",
    whatsappId: "",
    tagsText: "",
    source: "manual",
    leadStage: "New",
    followUpAt: "",
});

const templates = ref([]);
const templateSearch = ref("");
const templateForm = reactive({
    id: "",
    name: "",
    language: "en_US",
    category: "marketing",
    status: "draft",
    headerType: "none",
    headerImage: null,
    body: "",
    variablesText: "",
});
const automationRules = ref([]);
const analytics = ref({});
const analyticsFilters = reactive({ from: "", to: "" });
const apiUsage = ref(null);
const apiUsageFilters = reactive({ days: 30 });
const loadingApiUsage = ref(false);
const campaigns = ref([]);
const creatingCampaign = ref(false);
const campaignActionId = ref("");
const campaignCancelingId = ref("");
const campaignRemovingId = ref("");
const campaignContactSearch = ref("");
const campaignImportInput = ref(null);
const campaignManualAudienceInput = ref(null);
const campaignMediaInput = ref(null);
const campaignTemplateImageInput = ref(null);
const campaignImportDragging = ref(false);
const campaignImportFileName = ref("");
const campaignImportRows = ref([]);
const campaignImportRangeStart = ref(1);
const campaignImportRangeEnd = ref(1);
const campaignManualAudience = reactive({
    text: "",
    leadStage: "New",
});
const campaignForm = reactive({
    name: "",
    mode: defaultCampaignMode,
    templateName: "",
    language: "en_US",
    variablesText: "",
    templateHeaderImage: null,
    messageBody: "",
    mediaFiles: [],
    startAt: defaultCampaignStart(),
    intervalSeconds: 30,
    contactIds: [],
});
const messageListRef = ref(null);
const quickChatPhoneInputRef = ref(null);
const liveSync = reactive({
    eventBridge: false,
    refreshPending: false,
    lastEventAt: "",
    lastMessageAt: "",
});
const liveToast = reactive({
    title: "",
    text: "",
    conversationId: "",
});
let liveToastTimer = null;
let livePollTimer = null;
let liveRefreshTimer = null;
let removeLiveUpdateListener = null;
let removeOpenConversationListener = null;
let removeNotificationSoundArmListeners = null;
let notificationAudioContext = null;
let lastNotificationSoundAt = 0;

const selectedConversation = computed(() =>
    conversations.value.find((conversation) => conversation.id === selectedConversationId.value) || null
);

const selectedConversationWindow = computed(() =>
    customerServiceWindowState(selectedConversation.value)
);

const selectedConversationCanUseNormalMessages = computed(() =>
    Boolean(selectedConversation.value && selectedConversationWindow.value.active)
);

const selectedConversationWindowLabel = computed(() => {
    if (!selectedConversation.value) return "";
    if (selectedConversationWindow.value.active) {
        return selectedConversationWindow.value.expiresAt
            ? `Normal replies until ${shortDate(selectedConversationWindow.value.expiresAt)}`
            : "Normal replies open";
    }
    return "Template required";
});

const connectionLabel = computed(() => {
    if (settings.value?.mode && settings.value.mode !== "cloud_api") return "Cloud API setup required";
    const status = settings.value?.connectionStatus || "not_connected";
    if (status === "connected") return "Connected";
    if (status === "testing") return "Testing";
    if (status === "error") return "Error";
    return "Not connected";
});

const statusClass = computed(() => {
    if (settings.value?.mode && settings.value.mode !== "cloud_api") return "idle";
    const status = settings.value?.connectionStatus || "not_connected";
    return {
        connected: "ok",
        testing: "testing",
        error: "error",
    }[status] || "idle";
});

const whatsappApiBaseUrl = computed(() => {
    const localUrl = settings.value?.webhook?.localUrl || "http://127.0.0.1:28783/webhooks/whatsapp";
    try {
        return new URL(localUrl).origin;
    } catch (_) {
        return "http://127.0.0.1:28783";
    }
});

const savedMetaAppId = computed(() =>
    cleanDisplayText(settings.value?.cloud?.metaAppId)
);

const formMetaAppId = computed(() =>
    cleanDisplayText(cloudForm.metaAppId)
);

const effectiveMetaAppId = computed(() =>
    formMetaAppId.value || savedMetaAppId.value
);

const metaAppIdStatusLabel = computed(() => {
    if (formMetaAppId.value && formMetaAppId.value !== savedMetaAppId.value) return "Unsaved";
    return configuredLabel(Boolean(savedMetaAppId.value), settings.value?.cloud?.metaAppIdSource);
});

const businessProfilePhotoUrl = computed(() =>
    absoluteMediaUrl(settings.value?.businessProfile?.profilePictureLocalUrl)
);

const savedAccountName = computed(() =>
    cleanDisplayText(settings.value?.businessProfile?.accountName)
);

const metaAccountName = computed(() =>
    cleanDisplayText(settings.value?.businessProfile?.metaAccountName)
);

const accountDisplayName = computed(() =>
    savedAccountName.value ||
    metaAccountName.value ||
    cleanDisplayText(settings.value?.cloud?.businessPhone) ||
    "No account name set"
);

const accountNameDetail = computed(() => {
    if (savedAccountName.value) return "Custom setup name";
    if (metaAccountName.value) return "From Meta connection";
    return "Add a setup name";
});

const accountNameSourceLabel = computed(() => {
    if (savedAccountName.value) {
        const updated = shortDate(settings.value?.businessProfile?.accountNameUpdatedAt);
        return updated ? `Custom - ${updated}` : "Custom";
    }
    if (metaAccountName.value) {
        const updated = shortDate(settings.value?.businessProfile?.metaAccountNameUpdatedAt);
        return updated ? `Meta - ${updated}` : "Meta";
    }
    return "Cloud API";
});

const canSaveAccountName = computed(() =>
    !savingAccountName.value &&
    cleanDisplayText(accountNameForm.name).length <= 80 &&
    cleanDisplayText(accountNameForm.name) !== savedAccountName.value
);

const canSendTest = computed(() =>
    settings.value?.mode === "cloud_api" &&
    settings.value?.connectionStatus === "connected" &&
    normalizePhone(testMessage.to) &&
    testMessage.body.trim()
);

const canUseInAppMessaging = computed(() =>
    settings.value?.mode === "cloud_api" && settings.value?.connectionStatus === "connected"
);

const composerDisabledReason = computed(() => {
    if (!selectedConversation.value) return "";
    if (settings.value?.mode !== "cloud_api") return "Connect WhatsApp Cloud API to send from this app.";
    if (settings.value?.connectionStatus !== "connected") return "WhatsApp Cloud API is not connected.";
    if (!selectedConversationCanUseNormalMessages.value) return NORMAL_MESSAGE_WINDOW_CLOSED_MESSAGE;
    return "";
});

const normalComposerBlockedReason = computed(() =>
    composerDisabledReason.value
);

const normalComposerPlaceholder = computed(() =>
    normalComposerBlockedReason.value || "Type a reply"
);

const normalReplyButtonLabel = computed(() =>
    "Send Reply"
);

const replyMediaLimitError = computed(() =>
    replyMedia.value ? campaignMediaSizeError(replyMedia.value) : ""
);

const canSendReply = computed(() =>
    Boolean(
        selectedConversation.value &&
        canUseInAppMessaging.value &&
        !normalComposerBlockedReason.value &&
        (composer.value.trim() || replyMedia.value) &&
        !replyMediaLimitError.value
    )
);

const selectedTemplateSendTemplate = computed(() =>
    findTemplateById(templateSend.templateId, approvedTemplates.value) ||
    findTemplateByNameLanguage(templateSend.templateName, templateSend.language, approvedTemplates.value)
);

const templateSendVariableValues = computed(() => splitComma(templateSend.variablesText));

const selectedTemplateSendVariableCount = computed(() =>
    expectedTemplateVariableCount(selectedTemplateSendTemplate.value || {})
);

const templateSendVariableMismatch = computed(() =>
    Boolean(
        selectedTemplateSendTemplate.value &&
        selectedTemplateSendVariableCount.value !== templateSendVariableValues.value.length
    )
);

const selectedTemplateSendNeedsHeaderImage = computed(() =>
    templateHasImageHeader(selectedTemplateSendTemplate.value)
);

const templateSendHeaderImageReady = computed(() =>
    !selectedTemplateSendNeedsHeaderImage.value ||
    Boolean(templateSend.headerImage || templateDefaultHeaderImage(selectedTemplateSendTemplate.value))
);

const templateSendDisabledReason = computed(() => {
    if (templatesFeatureDisabled) return "Templates are coming soon.";
    if (!selectedConversation.value) return "Select a conversation first.";
    if (!canUseInAppMessaging.value) return "Connect WhatsApp Cloud API to send templates.";
    if (!selectedTemplateSendTemplate.value) return "Choose an approved Meta template.";
    if (!isTemplateApproved(selectedTemplateSendTemplate.value)) return "Choose a template marked approved.";
    if (!templateSendHeaderImageReady.value) return "Select the image for this template header.";
    if (templateImageSizeError(templateSend.headerImage)) return templateImageSizeError(templateSend.headerImage);
    if (templateSendVariableMismatch.value) {
        const expected = selectedTemplateSendVariableCount.value;
        const provided = templateSendVariableValues.value.length;
        return `This template needs ${expected} variable${expected === 1 ? "" : "s"}; ${provided} provided.`;
    }
    return "";
});

const canSendSelectedTemplate = computed(() =>
    !templateSendDisabledReason.value
);

const selectedBulkConversations = computed(() =>
    conversations.value.filter((conversation) => selectedConversationIds.value.includes(conversation.id))
);

const allVisibleConversationsSelected = computed(() =>
    conversations.value.length > 0 && conversations.value.every((conversation) => selectedConversationIds.value.includes(conversation.id))
);

const bulkMediaLimitErrors = computed(() =>
    bulkMediaFiles.value
        .map(campaignMediaSizeError)
        .filter(Boolean)
);

const canSendBulkMessage = computed(() =>
    Boolean(
        canUseInAppMessaging.value &&
        selectedBulkConversations.value.length &&
        (bulkMessage.value.trim() || bulkMediaFiles.value.length) &&
        !bulkMediaLimitErrors.value.length &&
        !deletingConversations.value &&
        !bulkSending.value
    )
);

const canDeleteSelectedConversations = computed(() =>
    Boolean(selectedConversationIds.value.length && !bulkSending.value && !deletingConversations.value)
);

const bulkSendStatusLabel = computed(() => {
    if (deletingConversations.value) {
        return `Deleting ${selectedConversationIds.value.length} selected`;
    }
    if (bulkSending.value) {
        const completed = bulkSendProgress.sent + bulkSendProgress.failed;
        return `Sending ${completed}/${bulkSendProgress.total}`;
    }
    if (!canUseInAppMessaging.value) return "Connect Cloud API to send";
    if (bulkMediaLimitErrors.value.length) return "Attachment too large";
    if (!selectedBulkConversations.value.length) return "No chats selected";
    const attachmentCount = bulkMediaFiles.value.length;
    const targetLabel = `${selectedBulkConversations.value.length} chat${selectedBulkConversations.value.length === 1 ? "" : "s"}`;
    return attachmentCount
        ? `${targetLabel}, ${attachmentCount} attachment${attachmentCount === 1 ? "" : "s"}`
        : `${targetLabel} ready`;
});

const selectedQuickChatTemplate = computed(() =>
    findTemplateById(quickChat.templateId, approvedTemplates.value) ||
    findTemplateByNameLanguage(quickChat.templateName, quickChat.templateLanguage, approvedTemplates.value)
);

const quickChatTemplateVariableValues = computed(() => splitComma(quickChat.templateVariablesText));

const selectedQuickChatTemplateVariableCount = computed(() =>
    expectedTemplateVariableCount(selectedQuickChatTemplate.value || {})
);

const quickChatTemplateVariableMismatch = computed(() =>
    Boolean(
        selectedQuickChatTemplate.value &&
        selectedQuickChatTemplateVariableCount.value !== quickChatTemplateVariableValues.value.length
    )
);

const selectedQuickChatTemplateNeedsHeaderImage = computed(() =>
    templateHasImageHeader(selectedQuickChatTemplate.value)
);

const quickChatTemplateHeaderImageReady = computed(() =>
    !selectedQuickChatTemplateNeedsHeaderImage.value ||
    Boolean(quickChat.templateHeaderImage || templateDefaultHeaderImage(selectedQuickChatTemplate.value))
);

const quickChatTemplateDisabledReason = computed(() => {
    if (templatesFeatureDisabled) return "Templates are coming soon.";
    if (!normalizePhone(quickChat.phone)) return "Enter a valid WhatsApp phone number.";
    if (!canUseInAppMessaging.value) return "Connect WhatsApp Cloud API to send templates.";
    if (!selectedQuickChatTemplate.value) return "Choose an approved Meta template.";
    if (!isTemplateApproved(selectedQuickChatTemplate.value)) return "Choose a template marked approved.";
    if (!quickChatTemplateHeaderImageReady.value) return "Select the image for this template header.";
    if (templateImageSizeError(quickChat.templateHeaderImage)) return templateImageSizeError(quickChat.templateHeaderImage);
    if (quickChatTemplateVariableMismatch.value) {
        const expected = selectedQuickChatTemplateVariableCount.value;
        const provided = quickChatTemplateVariableValues.value.length;
        return `This template needs ${expected} variable${expected === 1 ? "" : "s"}; ${provided} provided.`;
    }
    return "";
});

const canSendQuickChatTemplate = computed(() =>
    !quickChatTemplateDisabledReason.value
);

const allContactsSelected = computed(() =>
    contacts.value.length > 0 && contacts.value.every((contact) => selectedContactIds.value.includes(contact.id))
);

const contactSummaryCards = computed(() => {
    const contactPool = allContacts.value.length ? allContacts.value : contacts.value;
    const reachableContacts = contactPool.filter((contact) =>
        normalizePhone(contact.phone || contact.whatsappId)
    ).length;
    const taggedContacts = contactPool.filter((contact) =>
        Array.isArray(contact.tags) && contact.tags.length
    ).length;
    const dueFollowUps = contactPool.filter((contact) => {
        const followUpTime = Date.parse(contact.followUpAt || "");
        return Number.isFinite(followUpTime) && followUpTime <= Date.now();
    }).length;

    return [
        {
            label: "Total contacts",
            value: formatApiNumber(contactPool.length),
            detail: `${formatApiNumber(contacts.value.length)} shown in this view`,
            icon: "contacts",
            tone: "primary",
        },
        {
            label: "Reachable",
            value: formatApiNumber(reachableContacts),
            detail: "Phone or WhatsApp ID saved",
            icon: "phone",
            tone: "success",
        },
        {
            label: "Follow-ups due",
            value: formatApiNumber(dueFollowUps),
            detail: dueFollowUps ? "Needs team attention" : "No overdue follow-ups",
            icon: "calendar",
            tone: dueFollowUps ? "warning" : "neutral",
        },
        {
            label: "Segmented",
            value: formatApiNumber(taggedContacts),
            detail: `${formatApiNumber(selectedContactIds.value.length)} selected now`,
            icon: "folder-open",
            tone: "blue",
        },
    ];
});

const analyticsCards = computed(() => {
    const data = analytics.value || {};
    const total = Number(data.totalConversations || 0);
    const open = Number(data.openConversations || 0);
    const unread = Number(data.unreadConversations || 0);
    const sent = Number(data.messagesSent || 0);
    const received = Number(data.messagesReceived || 0);
    const failed = Number(data.failedMessages || 0);

    return [
        { label: "Total conversations", value: formatApiNumber(total), detail: `${formatApiNumber(open)} open now`, icon: "message", tone: "primary" },
        { label: "Open conversations", value: formatApiNumber(open), detail: "Active customer threads", icon: "inbox", tone: open ? "success" : "neutral" },
        { label: "Unread conversations", value: formatApiNumber(unread), detail: unread ? "Waiting for team response" : "Inbox is clear", icon: "bell", tone: unread ? "warning" : "success" },
        { label: "New contacts", value: formatApiNumber(data.newContacts || 0), detail: "Added during the selected window", icon: "contacts", tone: "blue" },
        { label: "API accepted", value: formatApiNumber(sent), detail: "Outbound messages accepted", icon: "send", tone: "success" },
        { label: "Messages received", value: formatApiNumber(received), detail: "Inbound customer messages", icon: "inbox", tone: "primary" },
        { label: "Failed messages", value: formatApiNumber(failed), detail: failed ? "Review delivery issues" : "No failures recorded", icon: "alert", tone: failed ? "danger" : "neutral" },
    ];
});

const analyticsInsightCards = computed(() => {
    const data = analytics.value || {};
    const total = Number(data.totalConversations || 0);
    const open = Number(data.openConversations || 0);
    const unread = Number(data.unreadConversations || 0);
    const sent = Number(data.messagesSent || 0);
    const failed = Number(data.failedMessages || 0);
    const queue = scheduledCampaigns.value.length;
    const unreadRate = total ? Math.round((unread / total) * 100) : 0;
    const openRate = total ? Math.round((open / total) * 100) : 0;
    const failureRate = sent ? Math.round((failed / sent) * 100) : 0;

    return [
        {
            label: "Inbox pressure",
            value: `${unreadRate}% unread`,
            detail: total ? `${formatApiNumber(unread)} of ${formatApiNumber(total)} conversations need review.` : "No conversation volume in this window yet.",
            tone: unread ? "warning" : "success",
        },
        {
            label: "Pipeline state",
            value: `${openRate}% open`,
            detail: open ? `${formatApiNumber(open)} active threads are still in motion.` : "No open threads are currently waiting in the CRM.",
            tone: open ? "primary" : "neutral",
        },
        {
            label: "Delivery health",
            value: `${failureRate}% failed`,
            detail: failed ? `${formatApiNumber(failed)} outbound messages need delivery review.` : "Outbound delivery has no recorded failures.",
            tone: failed ? "danger" : "success",
        },
        {
            label: "Campaign queue",
            value: formatApiNumber(queue),
            detail: queue ? `${formatApiNumber(scheduledCampaignRecipientCount.value)} recipients waiting in scheduled campaigns.` : "No scheduled campaign backlog.",
            tone: queue ? "primary" : "neutral",
        },
    ];
});

const LIMIT_PARAMETER_LABELS = {
    messagingLimit: "Messaging limit tier",
    limitScope: "Limit scope",
    limitSource: "Limit source",
    limitValue: "Limit value",
    last24HourUniqueRecipients: "Last 24h unique recipients",
    estimatedRemaining24HourRecipients: "Estimated 24h remaining",
    qualityRating: "Quality rating",
    phoneStatus: "Phone status",
    throughput: "Throughput",
    businessPhone: "Business phone",
    verifiedName: "Verified name",
    platformType: "Platform type",
    codeVerificationStatus: "Code verification",
    nameStatus: "Display name status",
    searchVisibility: "Search visibility",
    accountMode: "Account mode",
};

const PHONE_PARAMETER_LABELS = {
    id: "Phone Number ID",
    display_phone_number: "Display phone number",
    verified_name: "Verified name",
    quality_rating: "Quality rating",
    "quality_score.score": "Quality score",
    status: "Phone status",
    code_verification_status: "Code verification",
    platform_type: "Platform type",
    "throughput.level": "Throughput level",
    "throughput.status": "Throughput status",
    "throughput.mps": "Throughput MPS",
    name_status: "Display name status",
    new_name_status: "New display name status",
    search_visibility: "Search visibility",
    account_mode: "Account mode",
    messaging_limit_tier: "Messaging limit tier",
    whatsapp_business_manager_messaging_limit: "Business messaging limit",
};

const ACCOUNT_PARAMETER_LABELS = {
    id: "WABA ID",
    name: "WABA name",
    timezone_id: "Timezone",
    timezoneId: "Timezone",
    currency: "Currency",
    status: "WABA status",
    whatsapp_business_manager_messaging_limit: "Business messaging limit",
};

const LOCAL_USAGE_PARAMETER_LABELS = {
    periodDays: "Period days",
    outboundMessages: "Outbound messages",
    inboundMessages: "Inbound messages",
    templateMessages: "Template messages",
    mediaMessages: "Media messages",
    uniqueRecipients: "Unique recipients",
    "last24Hours.outboundMessages": "Last 24h outbound",
    "last24Hours.templateMessages": "Last 24h templates",
    "last24Hours.uniqueRecipients": "Last 24h recipients",
    "byStatus.queued": "Queued",
    "byStatus.sent": "Sent",
    "byStatus.delivered": "Delivered",
    "byStatus.read": "Read",
    "byStatus.failed": "Failed",
    "campaigns.total": "Campaigns total",
    "campaigns.scheduled": "Campaigns scheduled",
    "campaigns.running": "Campaigns running",
    "campaigns.completed": "Campaigns completed",
    "campaigns.canceled": "Campaigns canceled",
};

const REMOTE_USAGE_PARAMETER_LABELS = {
    "messaging.sent": "Meta sent",
    "messaging.delivered": "Meta delivered",
    "messaging.read": "Meta read",
    "messaging.failed": "Meta failed",
    "messaging.available": "Messaging analytics available",
    "conversations.total": "Conversations",
    "conversations.cost": "Conversation cost",
    "conversations.available": "Conversation analytics available",
};

const REQUEST_PARAMETER_LABELS = {
    status: "Status",
    checkedAt: "Checked at",
    days: "Days requested",
    "window.from": "Window from",
    "window.to": "Window to",
    error: "Last error",
};

const GRAPH_USAGE_LABELS = {
    call_count: "Call count",
    total_cputime: "CPU time",
    total_time: "Total time",
    estimated_time_to_regain_access: "Regain access",
};

const apiLimitStatusLabel = computed(() => {
    const status = cleanDisplayText(apiUsage.value?.status || "not_checked").toLowerCase();
    if (status === "ok") return "Healthy";
    if (status === "partial") return "Partial";
    if (status === "error") return "Error";
    return "Not checked";
});

const apiLimitStatusTone = computed(() => {
    const status = cleanDisplayText(apiUsage.value?.status || "not_checked").toLowerCase();
    if (status === "ok") return "success";
    if (status === "partial") return "warning";
    if (status === "error") return "danger";
    return "neutral";
});

const limitRemainingTone = computed(() => {
    const limits = apiUsage.value?.limits || {};
    const limitValue = Number(limits.limitValue || 0);
    const remaining = Number(limits.estimatedRemaining24HourRecipients || 0);
    if (!limitValue) return "neutral";
    const ratio = remaining / limitValue;
    if (ratio <= 0.1) return "danger";
    if (ratio <= 0.25) return "warning";
    return "success";
});

const apiLimitHealthCards = computed(() => {
    const usage = apiUsage.value || {};
    const limits = usage.limits || {};
    return [
        {
            label: "Status",
            value: apiLimitStatusLabel.value,
            detail: usage.error || "Latest API usage check",
            tone: apiLimitStatusTone.value,
        },
        {
            label: "Checked",
            value: shortDate(usage.checkedAt) || "Not checked",
            detail: `${usage.days || apiUsageFilters.days} day window`,
            tone: "neutral",
        },
        {
            label: "Limit Source",
            value: formatApiValue(limits.limitSource),
            detail: formatApiValue(limits.limitScope),
            tone: "neutral",
        },
        {
            label: "Parameters",
            value: formatApiNumber(apiLimitParameterCount.value),
            detail: "Returned and normalized",
            tone: "neutral",
        },
    ];
});

const apiLimitCards = computed(() => {
    const limits = apiUsage.value?.limits || {};
    const account = apiUsage.value?.account || {};
    return [
        { label: "Messaging limit", value: formatLimitTier(limits.messagingLimit), detail: formatApiValue(limits.messagingLimit), tone: "primary" },
        { label: "24h remaining", value: formatApiNumber(limits.estimatedRemaining24HourRecipients), detail: `${formatApiNumber(limits.last24HourUniqueRecipients)} used`, tone: limitRemainingTone.value },
        { label: "Quality rating", value: formatApiValue(limits.qualityRating), detail: "Meta phone quality", tone: qualityTone(limits.qualityRating) },
        { label: "Phone status", value: formatApiValue(limits.phoneStatus), detail: formatApiValue(limits.businessPhone), tone: statusTone(limits.phoneStatus) },
        { label: "Throughput", value: formatApiValue(limits.throughput), detail: "Messaging throughput", tone: "neutral" },
        { label: "Verified name", value: formatApiValue(limits.verifiedName), detail: formatApiValue(limits.nameStatus), tone: statusTone(limits.nameStatus) },
        { label: "Account mode", value: formatApiValue(limits.accountMode), detail: formatApiValue(limits.platformType), tone: "neutral" },
        { label: "WABA", value: formatApiValue(account.name || account.id), detail: formatApiValue(account.status || account.timezoneId), tone: statusTone(account.status) },
    ];
});

const apiLimitParameterSections = computed(() => {
    const usage = apiUsage.value || {};
    const raw = usage.raw || {};
    const sections = [
        {
            title: "Limit Parameters",
            rows: parameterRowsFromObject(usage.limits || {}, LIMIT_PARAMETER_LABELS, {
                includeEmpty: true,
                order: Object.keys(LIMIT_PARAMETER_LABELS),
            }),
        },
        {
            title: "Phone Parameters",
            rows: parameterRowsFromObject(flattenParameters(raw.phone || {}), PHONE_PARAMETER_LABELS, {
                order: Object.keys(PHONE_PARAMETER_LABELS),
            }),
        },
        {
            title: "WABA Parameters",
            rows: parameterRowsFromObject(flattenParameters(raw.account || usage.account || {}), ACCOUNT_PARAMETER_LABELS, {
                order: Object.keys(ACCOUNT_PARAMETER_LABELS),
            }),
        },
        {
            title: "Local Usage Parameters",
            rows: parameterRowsFromObject(flattenParameters(usage.localUsage || {}), LOCAL_USAGE_PARAMETER_LABELS, {
                order: Object.keys(LOCAL_USAGE_PARAMETER_LABELS),
            }),
        },
        {
            title: "Meta Analytics Parameters",
            rows: parameterRowsFromObject(flattenParameters(usage.remoteUsage || {}), REMOTE_USAGE_PARAMETER_LABELS, {
                order: Object.keys(REMOTE_USAGE_PARAMETER_LABELS),
            }),
        },
        {
            title: "Request Parameters",
            rows: parameterRowsFromObject(flattenParameters({
                status: usage.status,
                checkedAt: usage.checkedAt,
                days: usage.days || apiUsageFilters.days,
                window: usage.window || {},
                error: usage.error,
            }), REQUEST_PARAMETER_LABELS, {
                includeEmpty: true,
                order: Object.keys(REQUEST_PARAMETER_LABELS),
            }),
        },
    ];
    return sections.filter((section) => section.rows.length);
});

const apiLimitParameterCount = computed(() =>
    apiLimitParameterSections.value.reduce((sum, section) => sum + section.rows.length, 0)
);

const localUsageCards = computed(() => {
    const local = apiUsage.value?.localUsage || {};
    return [
        { label: "Outbound messages", value: local.outboundMessages || 0 },
        { label: "Template messages", value: local.templateMessages || 0 },
        { label: "Unique recipients", value: local.uniqueRecipients || 0 },
        { label: "Last 24h sends", value: local.last24Hours?.outboundMessages || 0 },
        { label: "24h recipients", value: local.last24Hours?.uniqueRecipients || 0 },
        { label: "Scheduled campaigns", value: local.campaigns?.scheduled || 0 },
    ];
});

const remoteUsageCards = computed(() => {
    const remote = apiUsage.value?.remoteUsage || {};
    return [
        { label: "Meta sent", value: formatApiNumber(remote.messaging?.sent) },
        { label: "Meta delivered", value: formatApiNumber(remote.messaging?.delivered) },
        { label: "Meta read", value: formatApiNumber(remote.messaging?.read) },
        { label: "Meta failed", value: formatApiNumber(remote.messaging?.failed) },
        { label: "Conversations", value: formatApiNumber(remote.conversations?.total) },
        { label: "Conversation cost", value: formatApiNumber(remote.conversations?.cost) },
    ];
});

const apiUsageErrorRows = computed(() =>
    Array.isArray(apiUsage.value?.requestErrors) ? apiUsage.value.requestErrors : []
);

const graphUsageRows = computed(() => {
    const usage = apiUsage.value?.graphUsage || {};
    const rows = [];
    for (const [key, value] of Object.entries(usage.app || {})) {
        rows.push({ key: `app-${key}`, label: `App ${graphUsageLabel(key)}`, value: formatApiValue(value) });
    }
    for (const [businessId, value] of Object.entries(usage.business || {})) {
        rows.push({ key: `business-${businessId}`, label: "Business", value: businessId });
        for (const [entryIndex, entry] of normalizeGraphUsageEntries(value).entries()) {
            const type = cleanDisplayText(entry.type);
            if (type) {
                rows.push({
                    key: `business-${businessId}-${entryIndex}-type`,
                    label: "Use case",
                    value: formatGraphUsageType(type),
                });
            }
            for (const key of Object.keys(GRAPH_USAGE_LABELS)) {
                if (entry[key] !== undefined) {
                    rows.push({
                        key: `business-${businessId}-${entryIndex}-${key}`,
                        label: graphUsageLabel(key),
                        value: formatApiValue(entry[key]),
                    });
                }
            }
        }
    }
    for (const [key, value] of Object.entries(usage.page || {})) {
        rows.push({ key: `page-${key}`, label: `Page ${graphUsageLabel(key)}`, value: formatApiValue(value) });
    }
    return rows;
});

const approvedTemplates = computed(() =>
    templates.value.filter((template) => isTemplateApproved(template))
);

const draftTemplates = computed(() =>
    templates.value.filter((template) => !isTemplateApproved(template))
);

const templateStatsCards = computed(() => {
    const languages = new Set(templates.value.map((template) => cleanDisplayText(template.language)).filter(Boolean));
    return [
        { label: "Total", value: templates.value.length },
        { label: "Approved", value: approvedTemplates.value.length },
        { label: "Drafts", value: draftTemplates.value.length },
        { label: "Languages", value: languages.size },
    ];
});

const templateLanguageCount = computed(() =>
    new Set(templates.value.map((template) => cleanDisplayText(template.language)).filter(Boolean)).size
);

const filteredTemplates = computed(() => {
    const search = templateSearch.value.trim().toLowerCase();
    if (!search) return templates.value;
    return templates.value.filter((template) =>
        [
            template.name,
            template.language,
            template.category,
            template.status,
            template.body,
            ...(template.variables || []),
        ].join(" ").toLowerCase().includes(search)
    );
});

const templateSendReadinessLabel = computed(() => {
    if (templateSendDisabledReason.value) return templateSendDisabledReason.value;
    const count = selectedTemplateSendVariableCount.value;
    return count
        ? `Ready with ${count} variable${count === 1 ? "" : "s"}.`
        : "Ready to send without variables.";
});

const templateSendStatusTone = computed(() =>
    templateSendDisabledReason.value ? "warning" : "ready"
);

const templateSendPreview = computed(() =>
    renderTemplatePreview(
        selectedTemplateSendTemplate.value?.body || "",
        templateSendVariableValues.value,
        "Choose a template to preview the message."
    )
);

const quickChatTemplateReadinessLabel = computed(() => {
    if (quickChatTemplateDisabledReason.value) return quickChatTemplateDisabledReason.value;
    const count = selectedQuickChatTemplateVariableCount.value;
    return count
        ? `Ready with ${count} variable${count === 1 ? "" : "s"}.`
        : "Ready to send without variables.";
});

const templateVariableLabels = computed(() => splitComma(templateForm.variablesText));

const templateBodyVariableCount = computed(() =>
    templateBodyParameterCount(templateForm.body)
);

const templateBodyCharacters = computed(() =>
    templateBodyCharacterCount(templateForm.body)
);

const normalizedTemplateLanguage = computed(() =>
    normalizeTemplateLanguageInput(templateForm.language || "en_US")
);

const normalizedTemplateVariableLabels = computed(() =>
    normalizeTemplateVariableLabels(templateForm.body, templateVariableLabels.value)
);

const templateFormWarnings = computed(() => {
    const warnings = [];
    if (templateBodyCharacters.value > WHATSAPP_TEMPLATE_BODY_MAX_CHARS) {
        warnings.push(`Template body is ${templateBodyCharacters.value} characters. Keep it at ${WHATSAPP_TEMPLATE_BODY_MAX_CHARS} or less before sending it to Meta.`);
    }
    if (templateForm.language.trim() && !isValidMetaTemplateLanguageCode(templateForm.language)) {
        warnings.push("Use a Meta language code such as en_US.");
    }
    if (templateBodyVariableCount.value && templateVariableLabels.value.length > templateBodyVariableCount.value) {
        warnings.push("Extra variable labels will be ignored.");
    }
    if (templateBodyVariableCount.value && templateVariableLabels.value.length < templateBodyVariableCount.value) {
        warnings.push("Missing variable labels will be filled automatically.");
    }
    if (templateForm.name.trim() && !isValidMetaTemplateName(templateForm.name)) {
        warnings.push("Meta template names start with a lowercase letter and use lowercase letters, numbers, and underscores only.");
    }
    if (templateForm.status === "approved" && (!templateForm.name.trim() || !templateForm.body.trim())) {
        warnings.push("Approved templates need a Meta template name and body.");
    }
    if (templateForm.category === "authentication") {
        warnings.push("Authentication templates use Meta's fixed OTP format and cannot be submitted from this text-body form yet.");
    }
    if (templateForm.headerType === "image" && !effectiveMetaAppId.value) {
        warnings.push("Meta App ID is required before submitting image header templates to Meta.");
    }
    if (templateForm.headerType === "image" && formMetaAppId.value && formMetaAppId.value !== savedMetaAppId.value) {
        warnings.push("Unsaved Meta App ID will be saved before the image upload.");
    }
    if (templateForm.headerType === "image" && !templateForm.headerImage) {
        warnings.push("Choose a JPG or PNG header image before submitting to Meta.");
    }
    const imageSizeError = templateImageSizeError(templateForm.headerImage);
    if (imageSizeError) warnings.push(imageSizeError);
    return warnings;
});

const templatePreviewBody = computed(() =>
    renderTemplatePreview(templateForm.body, normalizedTemplateVariableLabels.value, "Write a template body to preview it.")
);

const campaignRows = computed(() => uniqueCampaignRows(campaigns.value));

const campaignSummaryCards = computed(() => [
    { label: "Scheduled", value: campaignRows.value.filter((campaign) => campaign.status === "scheduled").length },
    { label: "Running", value: campaignRows.value.filter((campaign) => campaign.status === "running").length },
    { label: "API accepted", value: campaignRows.value.reduce((sum, campaign) => sum + Number(campaign.totals?.accepted || 0), 0) },
    { label: "Failed", value: campaignRows.value.reduce((sum, campaign) => sum + Number(campaign.totals?.failed || 0), 0) },
]);

const scheduledCampaigns = computed(() =>
    campaignRows.value
        .filter(isScheduledCampaignInQueue)
        .sort(compareCampaignByNextSend)
);

const campaignArchiveCampaigns = computed(() =>
    campaignRows.value
        .filter((campaign) => !isScheduledCampaignInQueue(campaign))
        .sort(compareCampaignByRecentUpdate)
);

const scheduledCampaignRecipientCount = computed(() =>
    scheduledCampaigns.value.reduce((sum, campaign) => sum + campaignPendingCount(campaign), 0)
);

const runningCampaignCount = computed(() =>
    scheduledCampaigns.value.filter((campaign) => cleanDisplayText(campaign.status).toLowerCase() === "running").length
);

const nextScheduledCampaign = computed(() =>
    scheduledCampaigns.value.find((campaign) => nextCampaignTime(campaign)) || scheduledCampaigns.value[0] || null
);

const nextScheduledCampaignTimeLabel = computed(() =>
    nextScheduledCampaign.value ? nextCampaignLabel(nextScheduledCampaign.value) : "No sends queued"
);

const nextScheduledCampaignName = computed(() =>
    nextScheduledCampaign.value?.name || "Schedule a campaign"
);

const campaignContactPool = computed(() =>
    allContacts.value.length ? allContacts.value : contacts.value
);

const campaignSavedSelectedContacts = computed(() =>
    campaignContactPool.value.filter((contact) => campaignForm.contactIds.includes(contact.id))
);

const campaignImportSelectedRows = computed(() => {
    if (!campaignImportRows.value.length) return [];
    const start = clampInteger(campaignImportRangeStart.value, 1, campaignImportRows.value.length, 1);
    const end = clampInteger(campaignImportRangeEnd.value, start, campaignImportRows.value.length, campaignImportRows.value.length);
    return campaignImportRows.value.slice(start - 1, end);
});

const campaignImportSelectedContacts = computed(() => {
    const seenPhones = new Set();
    return campaignImportSelectedRows.value
        .map(campaignContactFromImportRow)
        .filter((contact) => {
            if (!contact.phone || seenPhones.has(contact.phone)) return false;
            seenPhones.add(contact.phone);
            return true;
        });
});

const campaignManualParsed = computed(() =>
    parseCampaignManualAudience(campaignManualAudience.text)
);

const campaignManualRows = computed(() =>
    campaignManualParsed.value.rows
);

const campaignManualInvalidCount = computed(() =>
    campaignManualParsed.value.invalidCount
);

const campaignManualDuplicateCount = computed(() =>
    campaignManualParsed.value.duplicateCount
);

const campaignManualSelectedContacts = computed(() =>
    campaignManualRows.value.map(campaignContactFromImportRow)
);

const campaignSelectedContacts = computed(() => {
    const seen = new Set();
    const selected = [];
    const addContact = (contact = {}) => {
        const phone = normalizePhone(contact.phone || contact.whatsappId);
        const key = phone ? `phone:${phone}` : contact.id ? `id:${contact.id}` : "";
        if (!key || seen.has(key)) return;
        seen.add(key);
        selected.push(contact);
    };
    campaignSavedSelectedContacts.value.forEach(addContact);
    campaignManualSelectedContacts.value.forEach(addContact);
    campaignImportSelectedContacts.value.forEach(addContact);
    return selected;
});

const campaignManualPreviewRows = computed(() =>
    campaignManualSelectedContacts.value.slice(0, 30)
);

const campaignManualPreviewOverflow = computed(() =>
    Math.max(0, campaignManualSelectedContacts.value.length - campaignManualPreviewRows.value.length)
);

const campaignImportPreviewRows = computed(() =>
    campaignImportSelectedContacts.value.slice(0, 30)
);

const campaignImportPreviewOverflow = computed(() =>
    Math.max(0, campaignImportSelectedContacts.value.length - campaignImportPreviewRows.value.length)
);

const campaignImportStatus = computed(() => {
    if (!campaignImportFileName.value) return "CSV, XLS, or XLSX with phone numbers";
    if (!campaignImportRows.value.length) return "No valid phone numbers detected";
    return `${campaignImportRows.value.length} number${campaignImportRows.value.length === 1 ? "" : "s"} detected`;
});

const campaignManualStatus = computed(() => {
    if (!campaignManualAudience.text.trim()) return "Numbers are saved as contacts when the campaign is created.";
    const parts = [`${campaignManualSelectedContacts.value.length} valid`];
    if (campaignManualDuplicateCount.value) {
        parts.push(`${campaignManualDuplicateCount.value} duplicate${campaignManualDuplicateCount.value === 1 ? "" : "s"} ignored`);
    }
    if (campaignManualInvalidCount.value) {
        parts.push(`${campaignManualInvalidCount.value} invalid line${campaignManualInvalidCount.value === 1 ? "" : "s"}`);
    }
    return parts.join(" - ");
});

const campaignHasAudienceInput = computed(() =>
    Boolean(
        campaignForm.contactIds.length ||
        campaignImportRows.value.length ||
        campaignManualAudience.text.trim()
    )
);

const filteredCampaignContacts = computed(() => {
    const search = campaignContactSearch.value.trim().toLowerCase();
    const source = campaignContactPool.value;
    if (!search) return source;
    return source.filter((contact) =>
        [
            contact.name,
            contact.phone,
            contact.whatsappId,
            contact.leadStage,
            contact.source,
            ...(contact.tags || []),
        ].join(" ").toLowerCase().includes(search)
    );
});

const selectedCampaignTemplate = computed(() =>
    findTemplateByNameLanguage(campaignForm.templateName, campaignForm.language)
);

const selectedCampaignTemplateVariableCount = computed(() =>
    selectedCampaignTemplate.value ? expectedTemplateVariableCount(selectedCampaignTemplate.value) : 0
);

const isTemplateCampaign = computed(() => campaignForm.mode !== "message");
const isNormalMessageCampaign = computed(() => campaignForm.mode === "message");

const selectedCampaignTemplateStatus = computed(() => {
    if (templatesFeatureDisabled) return "Coming soon";
    if (!campaignForm.templateName) return "Choose a template";
    if (!selectedCampaignTemplate.value) return "Not found locally";
    if (!isValidMetaTemplateName(selectedCampaignTemplate.value.name)) return "Invalid Meta name";
    return isTemplateApproved(selectedCampaignTemplate.value) ? "Approved locally" : "Draft or not approved";
});

const campaignVariableValues = computed(() =>
    splitComma(campaignForm.variablesText)
);

const campaignVariableMismatch = computed(() =>
    Boolean(
        isTemplateCampaign.value &&
        selectedCampaignTemplate.value &&
        selectedCampaignTemplateVariableCount.value !== campaignVariableValues.value.length
    )
);

const selectedCampaignTemplateNeedsHeaderImage = computed(() =>
    isTemplateCampaign.value && templateHasImageHeader(selectedCampaignTemplate.value)
);

const campaignTemplateHeaderImageReady = computed(() =>
    !selectedCampaignTemplateNeedsHeaderImage.value ||
    Boolean(campaignForm.templateHeaderImage || templateDefaultHeaderImage(selectedCampaignTemplate.value))
);

const campaignTemplateHeaderImageSizeError = computed(() =>
    templateImageSizeError(campaignForm.templateHeaderImage)
);

const normalCampaignMessageText = computed(() =>
    String(campaignForm.messageBody || "").trim()
);

const campaignMediaLimitErrors = computed(() =>
    campaignForm.mediaFiles
        .map(campaignMediaSizeError)
        .filter(Boolean)
);

const normalCampaignContentReady = computed(() =>
    Boolean(normalCampaignMessageText.value || campaignForm.mediaFiles.length) &&
    !campaignMediaLimitErrors.value.length
);

const campaignContentReady = computed(() => {
    if (isNormalMessageCampaign.value) return normalCampaignContentReady.value;
    if (templatesFeatureDisabled) return false;
    return isTemplateApproved(selectedCampaignTemplate.value) &&
        !campaignVariableMismatch.value &&
        campaignTemplateHeaderImageReady.value &&
        !campaignTemplateHeaderImageSizeError.value;
});

const campaignStartsImmediately = computed(() =>
    isCampaignStartImmediate(campaignForm.startAt)
);

const campaignLaunchLabel = computed(() =>
    campaignStartsImmediately.value ? "Starts now" : "Scheduled"
);

const campaignDeliveryTitle = computed(() =>
    isTemplateCampaign.value ? "Approved template delivery" : "Direct message delivery"
);

const campaignDeliveryDetail = computed(() => {
    if (isTemplateCampaign.value) {
        if (templatesFeatureDisabled) return "Template campaigns are coming soon and temporarily disabled while we update them.";
        return "Templates can start conversations with new or inactive customers.";
    }
    return "Normal messages are only queued for customers who messaged within the last 24 hours.";
});

const campaignSubmitIcon = computed(() =>
    campaignStartsImmediately.value ? "send" : "calendar"
);

const campaignSubmitLabel = computed(() => {
    if (creatingCampaign.value) return campaignStartsImmediately.value ? "Launching..." : "Scheduling...";
    return campaignStartsImmediately.value ? "Launch Campaign" : "Schedule Campaign";
});

const campaignSubmitHint = computed(() => {
    if (creatingCampaign.value) return "Creating the campaign and preparing the delivery queue.";
    if (!canCreateCampaign.value) return campaignWarnings.value[0] || "Complete the checklist before sending.";
    if (campaignStartsImmediately.value) {
        return `Ready to send ${campaignReadyRecipientCount.value} recipient${campaignReadyRecipientCount.value === 1 ? "" : "s"} now.`;
    }
    return `Ready to schedule ${campaignReadyRecipientCount.value} recipient${campaignReadyRecipientCount.value === 1 ? "" : "s"}.`;
});

const campaignReviewItems = computed(() => [
    {
        label: "Delivery",
        value: campaignDeliveryTitle.value,
        detail: campaignContentStatus.value,
    },
    {
        label: "Audience",
        value: `${campaignReadyRecipientCount.value} ready`,
        detail: `${campaignAudienceReadiness.value.selected} selected, ${campaignAudienceReadiness.value.skipped} skipped`,
    },
    {
        label: "Launch",
        value: campaignLaunchLabel.value,
        detail: campaignStartsImmediately.value ? "First send starts as soon as the campaign is created." : `Starts ${shortDate(dateTimeLocalToIso(campaignForm.startAt))}`,
    },
    {
        label: "Pacing",
        value: campaignPacingLabel.value,
        detail: `Estimated finish ${campaignEstimatedFinishLabel.value}`,
    },
]);

const campaignAudienceReadiness = computed(() => {
    let ready = 0;
    let invalid = 0;
    let outsideWindow = 0;
    for (const contact of campaignSelectedContacts.value) {
        const hasPhone = Boolean(normalizePhone(contact.phone || contact.whatsappId));
        if (!hasPhone) {
            invalid += 1;
            continue;
        }
        if (isNormalMessageCampaign.value && !customerServiceWindowState(contact).active) {
            outsideWindow += 1;
            continue;
        }
        ready += 1;
    }
    return {
        selected: campaignSelectedContacts.value.length,
        ready,
        invalid,
        outsideWindow,
        skipped: campaignSelectedContacts.value.length - ready,
    };
});

const campaignReadyRecipientCount = computed(() =>
    campaignAudienceReadiness.value.ready
);

const campaignAudienceCards = computed(() => [
    { label: "Selected", value: campaignAudienceReadiness.value.selected, tone: "neutral" },
    { label: "Ready", value: campaignAudienceReadiness.value.ready, tone: "success" },
    ...(campaignManualSelectedContacts.value.length
        ? [{ label: "Typed", value: campaignManualSelectedContacts.value.length, tone: "neutral" }]
        : []),
    ...(campaignAudienceReadiness.value.invalid
        ? [{ label: "Invalid", value: campaignAudienceReadiness.value.invalid, tone: "warning" }]
        : []),
    ...(campaignAudienceReadiness.value.outsideWindow
        ? [{ label: "Need template", value: campaignAudienceReadiness.value.outsideWindow, tone: "warning" }]
        : []),
    { label: "Skipped", value: campaignAudienceReadiness.value.skipped, tone: "danger" },
]);

const campaignWarnings = computed(() => {
    const warnings = [];
    if (settings.value?.mode !== "cloud_api") warnings.push("Save the Official Cloud API setup before scheduling campaigns.");
    if (isTemplateCampaign.value && templatesFeatureDisabled) warnings.push("Template campaigns are coming soon and temporarily disabled while we update them.");
    if (isTemplateCampaign.value && !templates.value.length) warnings.push("Create a template record that matches the approved template in Meta.");
    if (isTemplateCampaign.value && selectedCampaignTemplate.value && !isValidMetaTemplateName(selectedCampaignTemplate.value.name)) {
        warnings.push("Use the exact Meta template identifier, for example business_app; it must start with a lowercase letter.");
    } else if (isTemplateCampaign.value && campaignForm.templateName && !isTemplateApproved(selectedCampaignTemplate.value)) {
        warnings.push("Scheduled campaigns should use a template marked Approved in Meta.");
    }
    if (campaignVariableMismatch.value) {
        warnings.push(`Selected template expects ${selectedCampaignTemplateVariableCount.value} variable${selectedCampaignTemplateVariableCount.value === 1 ? "" : "s"} but ${campaignVariableValues.value.length} value${campaignVariableValues.value.length === 1 ? "" : "s"} are set.`);
    }
    if (selectedCampaignTemplateNeedsHeaderImage.value && !campaignTemplateHeaderImageReady.value) {
        warnings.push("Select the image for this template header.");
    }
    if (campaignTemplateHeaderImageSizeError.value) warnings.push(campaignTemplateHeaderImageSizeError.value);
    if (isNormalMessageCampaign.value && !normalCampaignMessageText.value && !campaignForm.mediaFiles.length) {
        warnings.push("Enter normal message text or attach media or a document.");
    }
    if (isNormalMessageCampaign.value && campaignMediaLimitErrors.value.length) {
        warnings.push(...campaignMediaLimitErrors.value);
    }
    if (isNormalMessageCampaign.value) {
        warnings.push("Normal messages are for active customer replies only. Use a template campaign for new customers or re-engagement.");
    }
    if (isNormalMessageCampaign.value && campaignAudienceReadiness.value.outsideWindow) {
        warnings.push(`${campaignAudienceReadiness.value.outsideWindow} recipient${campaignAudienceReadiness.value.outsideWindow === 1 ? "" : "s"} skipped because the 24-hour customer-service window is closed.`);
    }
    if (!campaignSelectedContacts.value.length) warnings.push("Choose saved contacts, type phone numbers, or import an audience.");
    if (campaignSelectedContacts.value.length && !campaignReadyRecipientCount.value) {
        warnings.push(campaignNoReadyRecipientMessage());
    }
    if (campaignManualSelectedContacts.value.length) {
        warnings.push("Typed phone numbers will be saved as CRM contacts with this campaign.");
    }
    if (campaignManualInvalidCount.value) {
        warnings.push(`${campaignManualInvalidCount.value} typed line${campaignManualInvalidCount.value === 1 ? "" : "s"} ignored because no valid phone number was found.`);
    }
    if (campaignManualDuplicateCount.value) {
        warnings.push(`${campaignManualDuplicateCount.value} duplicate typed number${campaignManualDuplicateCount.value === 1 ? "" : "s"} ignored.`);
    }
    if (campaignImportSelectedContacts.value.length) {
        warnings.push("Imported spreadsheet numbers will be saved as CRM contacts with this campaign.");
    }
    if (Number(campaignForm.intervalSeconds || 0) < 15) {
        warnings.push("Short send intervals can increase rate-limit and quality risk.");
    }
    return warnings;
});

const campaignReadinessLabel = computed(() => {
    if (canCreateCampaign.value) return "Ready";
    if (isTemplateCampaign.value && templatesFeatureDisabled) return "Coming soon";
    if (isTemplateCampaign.value && !campaignForm.templateName) return "Template needed";
    if (isTemplateCampaign.value && selectedCampaignTemplateNeedsHeaderImage.value && !campaignTemplateHeaderImageReady.value) return "Image needed";
    if (isTemplateCampaign.value && campaignTemplateHeaderImageSizeError.value) return "Image too large";
    if (isNormalMessageCampaign.value && campaignAudienceReadiness.value.outsideWindow && !campaignReadyRecipientCount.value) return "Template needed";
    if (isNormalMessageCampaign.value && campaignMediaLimitErrors.value.length) return "Media too large";
    if (isNormalMessageCampaign.value && !normalCampaignContentReady.value) return "Content needed";
    if (!campaignSelectedContacts.value.length) return "Audience needed";
    if (!campaignReadyRecipientCount.value) return "Recipients blocked";
    return "Needs review";
});

const campaignTemplatePreview = computed(() =>
    renderTemplatePreview(
        selectedCampaignTemplate.value?.body,
        campaignVariableValues.value,
        "Choose a template to preview campaign copy."
    )
);

const campaignMessagePreview = computed(() =>
    normalCampaignMessageText.value || (campaignForm.mediaFiles.length ? "[media only]" : "Write a normal message or attach media to preview it.")
);

const campaignPreviewLabel = computed(() =>
    isNormalMessageCampaign.value ? "Message preview" : "Template preview"
);

const campaignPreviewText = computed(() =>
    isNormalMessageCampaign.value ? campaignMessagePreview.value : campaignTemplatePreview.value
);

const campaignContentStatusLabel = computed(() =>
    isNormalMessageCampaign.value ? "Message status" : "Template status"
);

const campaignContentStatus = computed(() =>
    isNormalMessageCampaign.value
        ? (campaignMediaLimitErrors.value.length ? "Fix media limits" : normalCampaignContentReady.value ? "Normal message ready" : "Text or media needed")
        : selectedCampaignTemplateStatus.value
);

const campaignContentMetricLabel = computed(() =>
    isNormalMessageCampaign.value ? "Attachments" : "Expected variables"
);

const campaignContentMetricValue = computed(() =>
    isNormalMessageCampaign.value
        ? `${campaignForm.mediaFiles.length} attachment${campaignForm.mediaFiles.length === 1 ? "" : "s"}`
        : selectedCampaignTemplateVariableCount.value
);

const campaignEstimatedFinishLabel = computed(() => {
    if (!campaignReadyRecipientCount.value) return "No ready recipients";
    const start = new Date(dateTimeLocalToIso(campaignForm.startAt)).getTime();
    const interval = Math.max(0, Number(campaignForm.intervalSeconds || 0));
    const finish = new Date(start + Math.max(0, campaignReadyRecipientCount.value - 1) * interval * 1000);
    return shortDate(finish.toISOString());
});

const campaignPacingLabel = computed(() =>
    formatInterval(campaignForm.intervalSeconds)
);

const campaignChecklist = computed(() => [
    { label: "Cloud API selected", done: settings.value?.mode === "cloud_api" },
    {
        label: isNormalMessageCampaign.value ? "Normal message content set" : "Approved template selected",
        done: campaignContentReady.value,
    },
    {
        label: isNormalMessageCampaign.value ? "Recipient reply windows open" : "Template variables matched",
        done: isNormalMessageCampaign.value
            ? campaignReadyRecipientCount.value > 0
            : Boolean(selectedCampaignTemplate.value) && !campaignVariableMismatch.value,
    },
    { label: "Ready recipients selected", done: campaignReadyRecipientCount.value > 0 },
    { label: "Start time and pacing set", done: Boolean(campaignForm.startAt && Number(campaignForm.intervalSeconds || 0) > 0) },
]);

const canCreateCampaign = computed(() =>
    settings.value?.mode === "cloud_api" &&
    campaignContentReady.value &&
    campaignReadyRecipientCount.value > 0 &&
    !creatingCampaign.value
);

const canSubmitCampaignForm = computed(() =>
    canCreateCampaign.value
);

const openConversationCount = computed(() =>
    conversations.value.filter((conversation) => conversation.status === "open").length
);

const unreadConversationCount = computed(() =>
    conversations.value.filter((conversation) => Number(conversation.unreadCount || 0) > 0).length
);

const totalUnread = computed(() =>
    conversations.value.reduce((sum, conversation) => sum + Number(conversation.unreadCount || 0), 0)
);

const activeHeaderFacts = computed(() => [
    { label: "Contacts", value: formatApiNumber(contacts.value.length) },
    { label: "Open", value: formatApiNumber(analytics.value.openConversations ?? openConversationCount.value) },
    { label: "Unread", value: formatApiNumber(totalUnread.value) },
    { label: "Campaigns", value: formatApiNumber(campaigns.value.length) },
]);

const conversationFilterSummary = computed(() => {
    const labels = [];
    if (conversationFilters.status && conversationFilters.status !== "all") labels.push(conversationFilters.status);
    if (conversationFilters.leadStage && conversationFilters.leadStage !== "all") labels.push(conversationFilters.leadStage);
    if (conversationFilters.unreadOnly) labels.push("unread");
    if (conversationFilters.assignedAgent.trim()) labels.push(`agent: ${conversationFilters.assignedAgent.trim()}`);
    if (conversationFilters.tag.trim()) labels.push(`tag: ${conversationFilters.tag.trim()}`);
    return labels.length ? labels.join(", ") : "All chats";
});

const inboxSummaryCards = computed(() => [
    {
        label: "Open conversations",
        value: formatApiNumber(analytics.value.openConversations ?? openConversationCount.value),
        detail: "Active customer threads",
        icon: "folder-open",
        tone: "green",
    },
    {
        label: "Unread queue",
        value: formatApiNumber(analytics.value.unreadConversations ?? unreadConversationCount.value),
        detail: totalUnread.value ? `${formatApiNumber(totalUnread.value)} messages waiting` : "No unread messages",
        icon: "bell",
        tone: "amber",
    },
    {
        label: "Inbound messages",
        value: formatApiNumber(analytics.value.messagesReceived || 0),
        detail: "Saved from webhooks",
        icon: "inbox",
        tone: "blue",
    },
    {
        label: "API accepted",
        value: formatApiNumber(analytics.value.messagesSent || 0),
        detail: "Outbound sends accepted",
        icon: "send",
        tone: "ink",
    },
]);

const effectiveWebhookHealth = computed(() => {
    const health = webhookHealth.value || {};
    const webhook = settings.value?.webhook || {};
    return {
        ...health,
        localUrl: health.localUrl || webhook.localUrl || "",
        publicUrl: health.publicUrl || webhook.publicUrl || "",
        lastVerificationAt: health.lastVerificationAt || webhook.lastVerificationAt || "",
        lastEventAt: health.lastEventAt || webhook.lastEventAt || "",
        lastSignatureErrorAt: health.lastSignatureErrorAt || webhook.lastSignatureErrorAt || "",
        lastCallbackTestAt: health.lastCallbackTestAt || webhook.lastCallbackTestAt || "",
        lastCallbackTestStatus: health.lastCallbackTestStatus || webhook.lastCallbackTestStatus || "not_checked",
        lastCallbackTestError: health.lastCallbackTestError || webhook.lastCallbackTestError || "",
        verifyTokenConfigured: health.verifyTokenConfigured ?? Boolean(settings.value?.cloud?.webhookVerifyTokenConfigured),
        appSecretConfigured: health.appSecretConfigured ?? Boolean(settings.value?.cloud?.appSecretConfigured),
        status: health.status || "needs_check",
        issues: Array.isArray(health.issues) ? health.issues : [],
    };
});

const webhookStatusLabel = computed(() => {
    const health = effectiveWebhookHealth.value;
    if (checkingWebhook.value) return "Checking";
    if (sendingWebhookTest.value) return "Testing";
    if (health.status === "ready") return "Ready";
    if (health.status === "blocked") return "Blocked";
    return "Needs check";
});

const webhookStatusClass = computed(() => ({
    ready: effectiveWebhookHealth.value.status === "ready",
    blocked: effectiveWebhookHealth.value.status === "blocked",
    checking: checkingWebhook.value || sendingWebhookTest.value,
}));

const webhookIssueRows = computed(() =>
    effectiveWebhookHealth.value.issues.slice(0, 4)
);

const webhookPublicUrlLabel = computed(() =>
    effectiveWebhookHealth.value.publicUrl || "Missing"
);

const webhookLocalUrlLabel = computed(() =>
    effectiveWebhookHealth.value.localUrl || "Not running"
);

const webhookCallbackLabel = computed(() => {
    const health = effectiveWebhookHealth.value;
    if (!health.lastCallbackTestAt) return "Not checked";
    const when = shortDate(health.lastCallbackTestAt);
    if (health.lastCallbackTestStatus === "ok") return `Reachable - ${when}`;
    return `Failed - ${when}`;
});

const ngrokStatusLabel = computed(() => {
    if (startingNgrokTunnel.value || ngrokTunnel.value?.status === "starting") return "Starting";
    if (stoppingNgrokTunnel.value) return "Stopping";
    if (ngrokTunnel.value?.status === "running") return "Running";
    if (ngrokTunnel.value?.status === "error") return "Error";
    return "Stopped";
});

const ngrokStatusClass = computed(() => ({
    ready: ngrokTunnel.value?.status === "running",
    blocked: ngrokTunnel.value?.status === "error",
    checking: startingNgrokTunnel.value || stoppingNgrokTunnel.value || ngrokTunnel.value?.status === "starting",
}));

const ngrokTokenLabel = computed(() =>
    configuredLabel(ngrokTunnel.value?.authtokenConfigured, ngrokTunnel.value?.authtokenSource)
);

const ngrokPublicUrlLabel = computed(() =>
    ngrokTunnel.value?.publicUrl || ngrokTunnel.value?.lastPublicUrl || "Not running"
);

const ngrokWebhookUrlLabel = computed(() =>
    ngrokTunnel.value?.webhookUrl || ngrokTunnel.value?.lastWebhookUrl || "Not running"
);

const selectedCustomerName = computed(() =>
    selectedConversation.value?.contact?.name || selectedConversation.value?.title || selectedConversation.value?.phone || "Customer"
);

const liveStatusLabel = computed(() => {
    if (liveSync.refreshPending) return "Syncing";
    if (liveSync.eventBridge) return liveSync.lastEventAt ? `Live - ${shortDate(liveSync.lastEventAt)}` : "Live";
    return "Polling";
});

function setNotificationSoundEnabled(enabled) {
    notificationSoundEnabled.value = Boolean(enabled);
    if (typeof window !== "undefined") {
        try {
            window.localStorage?.setItem(NOTIFICATION_SOUND_STORAGE_KEY, notificationSoundEnabled.value ? "true" : "false");
        } catch {
            // Audio should stay usable even if local storage is blocked.
        }
    }
    if (notificationSoundEnabled.value) {
        void ensureNotificationAudio();
    }
}

function notificationAudioCtor() {
    if (typeof window === "undefined") return null;
    return window.AudioContext || window.webkitAudioContext || null;
}

function getNotificationAudioContext() {
    const AudioCtor = notificationAudioCtor();
    if (!AudioCtor) return null;
    if (!notificationAudioContext || notificationAudioContext.state === "closed") {
        notificationAudioContext = new AudioCtor();
    }
    return notificationAudioContext;
}

async function ensureNotificationAudio() {
    const context = getNotificationAudioContext();
    if (!context) return null;
    if (context.state === "suspended") {
        await context.resume();
    }
    return context;
}

function playTone(context, frequency, start, duration) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.085, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
}

function playIncomingMessageSound() {
    if (!notificationSoundEnabled.value) return;
    const now = Date.now();
    if (now - lastNotificationSoundAt < 900) return;
    lastNotificationSoundAt = now;

    ensureNotificationAudio()
        .then((context) => {
            if (!context) return;
            const start = context.currentTime + 0.01;
            playTone(context, 659.25, start, 0.11);
            playTone(context, 880, start + 0.12, 0.13);
        })
        .catch(() => {});
}

function installNotificationSoundArmListeners() {
    if (typeof window === "undefined" || removeNotificationSoundArmListeners) return;
    const arm = () => {
        if (notificationSoundEnabled.value) void ensureNotificationAudio();
        if (removeNotificationSoundArmListeners) {
            removeNotificationSoundArmListeners();
            removeNotificationSoundArmListeners = null;
        }
    };
    window.addEventListener("pointerdown", arm, { once: true });
    window.addEventListener("keydown", arm, { once: true });
    removeNotificationSoundArmListeners = () => {
        window.removeEventListener("pointerdown", arm);
        window.removeEventListener("keydown", arm);
    };
}

watch(selectedConversation, (conversation) => {
    conversationPatch.assignedAgent = conversation?.assignedAgent || "";
    conversationPatch.tagsText = (conversation?.tags || []).join(", ");
    conversationPatch.leadStage = conversation?.leadStage || "New";
    conversationPatch.followUpAt = conversation?.followUpAt || "";
}, { immediate: true });

watch(activeTab, (tab) => {
    if (tab === "inbox") scheduleLiveRefresh({ silent: true });
    if (tab === "campaigns") loadCampaigns();
    if (tab === "limits" && !apiUsage.value) loadApiUsage({ cachedOnly: true });
});

watch(() => settings.value?.businessProfile?.accountName, () => {
    if (!editingAccountName.value) syncAccountNameForm();
});

watch(templates, (rows) => {
    if (templatesFeatureDisabled) return;
    if (!campaignForm.templateName && approvedTemplates.value.length) {
        const template = approvedTemplates.value[0];
        campaignForm.templateName = template.name || "";
        campaignForm.language = template.language || "en_US";
    }
    if (!selectedTemplateSendTemplate.value && approvedTemplates.value.length) {
        applyTemplateSendTemplate(approvedTemplates.value[0]);
    }
    if (!selectedQuickChatTemplate.value && approvedTemplates.value.length) {
        applyQuickChatTemplate(approvedTemplates.value[0]);
    }
}, { immediate: true });

onMounted(async () => {
    installNotificationSoundArmListeners();
    await loadInitialData();
    autoStartNgrokTunnelOnOpen();
    registerLiveInboxEvents();
    startLivePolling();
});

onUnmounted(() => {
    if (liveToastTimer) clearTimeout(liveToastTimer);
    if (livePollTimer) clearInterval(livePollTimer);
    if (liveRefreshTimer) clearTimeout(liveRefreshTimer);
    if (removeLiveUpdateListener) removeLiveUpdateListener();
    if (removeOpenConversationListener) removeOpenConversationListener();
    if (removeNotificationSoundArmListeners) removeNotificationSoundArmListeners();
    if (notificationAudioContext?.state !== "closed") notificationAudioContext?.close?.().catch(() => {});
    revokeReplyMediaPreview();
});

async function crm(action, args = {}) {
    const safeArgs = toSerializableIpcValue(args) || {};
    const actionsRequiringTrialContext = new Set([
        "sendMessage",
        "sendTemplate",
        "createCampaign",
        "runCampaignNow",
        "runDueCampaigns",
    ]);
    if (actionsRequiringTrialContext.has(action)) {
        safeArgs.trialContext = await getTrialContext();
    }
    if (window.electronAPI?.whatsappCrm) {
        const result = await window.electronAPI.whatsappCrm(action, safeArgs);
        if (!result?.success && action !== "testConnection") {
            throw Object.assign(new Error(result?.error || "WhatsApp CRM request failed."), result || {});
        }
        return result;
    }

    return fallbackHttp(action, safeArgs);
}

function toSerializableIpcValue(value, seen = new WeakSet()) {
    if (isRef(value)) return toSerializableIpcValue(unref(value), seen);
    if (value === null) return null;
    if (value === undefined || typeof value === "function" || typeof value === "symbol") return undefined;
    if (typeof value === "bigint") return value.toString();
    if (typeof value !== "object") return value;
    if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : "";
    if (typeof File !== "undefined" && value instanceof File) {
        return {
            name: value.name || "",
            type: value.type || "",
            size: Number(value.size || 0),
            path: window.electronAPI?.getFilePath?.(value) || value.path || "",
        };
    }
    if (typeof Blob !== "undefined" && value instanceof Blob) {
        return { type: value.type || "", size: Number(value.size || 0) };
    }

    const raw = toRaw(value);
    if (seen.has(raw)) return null;
    seen.add(raw);

    if (Array.isArray(raw)) {
        const items = raw.map((item) => {
            const next = toSerializableIpcValue(item, seen);
            return next === undefined ? null : next;
        });
        seen.delete(raw);
        return items;
    }

    if (raw instanceof Set) {
        const items = Array.from(raw, (item) => {
            const next = toSerializableIpcValue(item, seen);
            return next === undefined ? null : next;
        });
        seen.delete(raw);
        return items;
    }

    if (raw instanceof Map) {
        const mapped = {};
        for (const [key, entry] of raw.entries()) {
            const next = toSerializableIpcValue(entry, seen);
            if (next !== undefined) mapped[String(key)] = next;
        }
        seen.delete(raw);
        return mapped;
    }

    const output = {};
    for (const [key, entry] of Object.entries(raw)) {
        const next = toSerializableIpcValue(entry, seen);
        if (next !== undefined) output[key] = next;
    }
    seen.delete(raw);
    return output;
}

function searchParamsFromObject(value = {}) {
    const params = new URLSearchParams();
    for (const [key, entry] of Object.entries(value || {})) {
        if (entry === undefined || entry === null || entry === "") continue;
        if (entry === false) continue;
        if (Array.isArray(entry)) {
            for (const item of entry) {
                if (item !== undefined && item !== null && item !== "") params.append(key, String(item));
            }
        } else {
            params.set(key, String(entry));
        }
    }
    return params.toString();
}

function filenameFromContentDisposition(value, fallback) {
    const match = String(value || "").match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
    return match ? decodeURIComponent(match[1]) : fallback;
}

async function fallbackDownloadContacts(args = {}) {
    const safeFormat = ["csv", "xlsx", "json"].includes(args.format) ? args.format : "csv";
    const response = await fetch(`${whatsappApiBaseUrl.value}/api/whatsapp/contacts/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...args, format: safeFormat }),
    });

    if (!response.ok) {
        let message = "Contacts export failed.";
        try {
            const result = await response.json();
            message = result.error || message;
        } catch (_) {}
        throw new Error(message);
    }

    const blob = await response.blob();
    const filename = filenameFromContentDisposition(
        response.headers.get("content-disposition"),
        `whatsapp-contacts.${safeFormat}`
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return {
        success: true,
        filePath: filename,
        count: Number(response.headers.get("x-contact-count")) || 0,
        format: safeFormat,
    };
}

async function fallbackHttp(action, args = {}) {
    const routes = {
        getSettings: ["GET", "/api/whatsapp/settings"],
        saveSettings: ["POST", "/api/whatsapp/settings"],
        testConnection: ["POST", "/api/whatsapp/test-connection"],
        sendMessage: ["POST", "/api/whatsapp/send-message"],
        sendTemplate: ["POST", "/api/whatsapp/send-template"],
        getApiUsage: ["GET", "/api/whatsapp/api-usage"],
        updateBusinessProfilePicture: ["POST", "/api/whatsapp/business-profile/photo"],
        getWebhookHealth: ["GET", "/api/whatsapp/webhook-health"],
        getDeliveryDiagnostics: ["GET", "/api/whatsapp/delivery-diagnostics"],
        checkWebhookReachability: ["POST", "/api/whatsapp/webhook-check"],
        sendWebhookTestMessage: ["POST", "/api/whatsapp/webhook-test-message"],
        getConversations: ["GET", "/api/whatsapp/conversations"],
        ensureConversation: ["POST", "/api/whatsapp/conversations"],
        getContacts: ["GET", "/api/whatsapp/contacts"],
        importContacts: ["POST", "/api/whatsapp/contacts/import"],
        getTemplates: ["GET", "/api/whatsapp/templates"],
        syncTemplatesFromMeta: ["POST", "/api/whatsapp/templates/sync"],
        submitTemplateToMeta: ["POST", "/api/whatsapp/templates/submit"],
        saveTemplate: ["POST", "/api/whatsapp/templates"],
        getCampaigns: ["GET", "/api/whatsapp/campaigns"],
        createCampaign: ["POST", "/api/whatsapp/campaigns"],
        getAutomationRules: ["GET", "/api/whatsapp/automation-rules"],
        saveAutomationRules: ["PUT", "/api/whatsapp/automation-rules"],
        getAnalytics: ["GET", "/api/whatsapp/analytics"],
        manualChatLink: ["POST", "/api/whatsapp/manual-chat-link"],
    };

    if (action === "exportContacts") return fallbackDownloadContacts(args);
    if (action === "saveContact") {
        if (args.id) routes[action] = ["PUT", `/api/whatsapp/contacts/${encodeURIComponent(args.id)}`];
        else routes[action] = ["POST", "/api/whatsapp/contacts"];
    }
    if (action === "removeContacts") {
        const ids = Array.isArray(args.ids) ? args.ids.filter(Boolean) : [args.id].filter(Boolean);
        if (ids.length === 1) {
            routes[action] = ["DELETE", `/api/whatsapp/contacts/${encodeURIComponent(ids[0])}`];
            args = {};
        } else {
            routes[action] = ["POST", "/api/whatsapp/contacts/delete"];
            args = { ids };
        }
    }
    if (action === "removeConversations") {
        const ids = Array.isArray(args.ids) ? args.ids.filter(Boolean) : [args.id].filter(Boolean);
        if (ids.length === 1) {
            routes[action] = ["DELETE", `/api/whatsapp/conversations/${encodeURIComponent(ids[0])}`];
            args = {};
        } else {
            routes[action] = ["POST", "/api/whatsapp/conversations/delete"];
            args = { ids };
        }
    }
    if (action === "getMessages") {
        routes[action] = ["GET", `/api/whatsapp/conversations/${encodeURIComponent(args.conversationId)}/messages`];
        args = {};
    }
    if (action === "updateConversation") {
        routes[action] = ["PUT", `/api/whatsapp/conversations/${encodeURIComponent(args.conversationId)}`];
        args = args.patch || {};
    }
    if (action === "addNote") {
        routes[action] = ["POST", `/api/whatsapp/conversations/${encodeURIComponent(args.conversationId)}/notes`];
    }
    if (action === "runCampaignNow") {
        routes[action] = ["POST", `/api/whatsapp/campaigns/${encodeURIComponent(args.id || args.campaignId)}/run-now`];
        args = {};
    }
    if (action === "cancelCampaign") {
        routes[action] = ["POST", `/api/whatsapp/campaigns/${encodeURIComponent(args.id || args.campaignId)}/cancel`];
        args = {};
    }
    if (action === "removeCampaign") {
        routes[action] = ["DELETE", `/api/whatsapp/campaigns/${encodeURIComponent(args.id || args.campaignId)}`];
        args = {};
    }

    const route = routes[action];
    if (!route) throw new Error("This action needs the Electron bridge.");
    const [method, url] = route;
    const query = method === "GET" ? searchParamsFromObject(args) : "";
    const response = await fetch(`${whatsappApiBaseUrl.value}${url}${query ? `?${query}` : ""}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "GET" || method === "DELETE" ? undefined : JSON.stringify(args),
    });
    const result = await response.json();
    if (!result.success && action !== "testConnection") {
        throw Object.assign(new Error(result.error || "WhatsApp CRM request failed."), result);
    }
    return result;
}

async function loadInitialData() {
    await Promise.all([
        loadSettings(),
        loadWebhookHealth({ silent: true }),
        loadNgrokTunnel({ silent: true }),
        loadConversations(),
        loadContacts(),
        loadTemplates(),
        loadCampaigns(),
        loadAutomationRules(),
        loadAnalytics(),
    ]);
}

function registerLiveInboxEvents() {
    if (window.electronAPI?.onWhatsAppCrmUpdate) {
        const cleanup = window.electronAPI.onWhatsAppCrmUpdate(handleWhatsAppCrmUpdate);
        removeLiveUpdateListener = typeof cleanup === "function" ? cleanup : null;
        liveSync.eventBridge = true;
    }

    if (window.electronAPI?.onWhatsAppCrmOpenConversation) {
        const cleanup = window.electronAPI.onWhatsAppCrmOpenConversation((payload = {}) => {
            openConversationFromNotice(payload.conversationId);
        });
        removeOpenConversationListener = typeof cleanup === "function" ? cleanup : null;
    }
}

function startLivePolling() {
    livePollTimer = setInterval(() => {
        if (activeTab.value === "inbox" || document.visibilityState === "visible") {
            scheduleLiveRefresh({ silent: true });
        }
    }, 15000);
}

function handleWhatsAppCrmUpdate(update = {}) {
    const messages = Array.isArray(update.messages) ? update.messages : [];
    liveSync.lastEventAt = update.receivedAt || new Date().toISOString();
    liveSync.lastMessageAt = messages[0]?.message?.timestamp || liveSync.lastMessageAt;

    if (update.type === "ngrok-tunnel") {
        if (update.tunnel) applyNgrokTunnel(update.tunnel);
        if (update.settings) {
            settings.value = update.settings;
            applySettingsToForms(update.settings);
        }
        if (update.webhookHealth) webhookHealth.value = update.webhookHealth;
    }

    if (update.campaign || update.removedCampaignId) {
        loadCampaigns({ silent: true });
    }

    if (Array.isArray(update.templates) && update.templates.length) {
        loadTemplates();
    }

    if (messages.length) {
        playIncomingMessageSound();
        showLiveToast(messages[0], messages.length);
    }

    scheduleLiveRefresh({ messages, silent: true });
}

function scheduleLiveRefresh({ messages = [], silent = true } = {}) {
    if (liveRefreshTimer) clearTimeout(liveRefreshTimer);
    liveRefreshTimer = setTimeout(() => {
        liveRefreshTimer = null;
        refreshLiveInbox({ messages, silent });
    }, 250);
}

async function refreshLiveInbox({ messages = [], silent = true } = {}) {
    liveSync.refreshPending = true;
    try {
        const previouslySelectedConversationId = selectedConversationId.value;
        const selectedMessageUpdate = messages.find((item) =>
            item.message?.conversationId && item.message.conversationId === previouslySelectedConversationId
        );
        await Promise.all([
            loadConversations({ silent, autoSelect: false, preserveSelected: Boolean(selectedMessageUpdate) }),
            loadContacts(),
            loadCampaigns({ silent: true }),
            loadAnalytics(),
        ]);

        if (selectedMessageUpdate?.conversation && !conversations.value.some((item) => item.id === previouslySelectedConversationId)) {
            conversations.value = [selectedMessageUpdate.conversation, ...conversations.value];
            selectedConversationId.value = previouslySelectedConversationId;
        }

        const selectedReceivedMessage = Boolean(
            previouslySelectedConversationId &&
            messages.some((item) => item.message?.conversationId === previouslySelectedConversationId)
        );
        const canMarkSelectedAsRead = document.visibilityState === "visible" && document.hasFocus?.();
        if (selectedConversationId.value && activeTab.value === "inbox" && (selectedReceivedMessage || canMarkSelectedAsRead)) {
            await loadMessages({ silent });
        }
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        liveSync.refreshPending = false;
    }
}

function showLiveToast(item = {}, count = 1) {
    const name = item.contact?.name || item.conversation?.title || item.contact?.phone || "WhatsApp";
    const body = item.message?.body || `${item.message?.type || "New"} message`;
    liveToast.title = count > 1 ? `${count} new WhatsApp messages` : `New message from ${name}`;
    liveToast.text = body;
    liveToast.conversationId = item.conversation?.id || item.message?.conversationId || "";

    if (liveToastTimer) clearTimeout(liveToastTimer);
    liveToastTimer = setTimeout(clearLiveToast, 7000);
}

function clearLiveToast() {
    liveToast.title = "";
    liveToast.text = "";
    liveToast.conversationId = "";
}

async function openConversationFromNotice(conversationId) {
    if (!conversationId) return;
    clearLiveToast();
    resetConversationFilters({ reload: false });
    activeTab.value = "inbox";
    await selectConversation(conversationId);
}

async function manualRefreshInbox() {
    await refreshAfterMessage();
    liveSync.lastEventAt = new Date().toISOString();
    setNotice("Inbox refreshed.", "success");
}

async function loadSettings() {
    try {
        const result = await crm("getSettings");
        settings.value = result.settings;
        applySettingsToForms(result.settings);
    } catch (err) {
        setNotice(err.message, "error");
    }
}

async function loadWebhookHealth(options = {}) {
    try {
        const result = await crm("getWebhookHealth");
        webhookHealth.value = result.webhookHealth || null;
    } catch (err) {
        if (!options.silent) setNotice(err.message, "error");
    }
}

async function loadNgrokTunnel(options = {}) {
    try {
        const result = await crm("getNgrokTunnel");
        applyNgrokTunnel(result.tunnel || null);
    } catch (err) {
        if (!options.silent) setNotice(err.message, "error");
    }
}

function applyNgrokTunnel(tunnel) {
    ngrokTunnel.value = tunnel;
    ngrokForm.domain = tunnel?.domain || "";
    ngrokForm.region = tunnel?.region || "";
}

function canAutoStartNgrokTunnel(tunnel = ngrokTunnel.value) {
    return Boolean(
        tunnel?.authtokenConfigured &&
        !tunnel.running &&
        tunnel.status !== "starting"
    );
}

async function autoStartNgrokTunnelOnOpen() {
    if (startingNgrokTunnel.value || stoppingNgrokTunnel.value) return;
    if (!canAutoStartNgrokTunnel()) return;
    await startNgrokTunnel({ silent: true });
}

async function saveNgrokTunnel() {
    savingNgrokTunnel.value = true;
    try {
        const result = await crm("saveNgrokTunnel", { ...ngrokForm });
        const shouldStartAfterSave = canAutoStartNgrokTunnel(result.tunnel || null);
        applyNgrokTunnel(result.tunnel || null);
        ngrokForm.authtoken = "";
        if (shouldStartAfterSave) {
            await startNgrokTunnel({ successMessage: "Ngrok tunnel settings saved and started." });
        } else {
            setNotice("Ngrok tunnel settings saved.", "success");
        }
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        savingNgrokTunnel.value = false;
    }
}

async function startNgrokTunnel(options = {}) {
    const silent = Boolean(options?.silent);
    const successMessage = typeof options?.successMessage === "string"
        ? options.successMessage
        : "Ngrok tunnel started.";

    startingNgrokTunnel.value = true;
    try {
        const result = await crm("startNgrokTunnel", { ...ngrokForm });
        applyNgrokTunnel(result.tunnel || null);
        ngrokForm.authtoken = "";
        if (result.settings) {
            settings.value = result.settings;
            applySettingsToForms(result.settings);
        }
        if (result.webhookHealth) webhookHealth.value = result.webhookHealth;
        if (!silent) setNotice(successMessage, "success");
    } catch (err) {
        if (err.tunnel) applyNgrokTunnel(err.tunnel);
        if (!silent) setNotice(err.message, "error");
    } finally {
        startingNgrokTunnel.value = false;
    }
}

async function stopNgrokTunnel() {
    stoppingNgrokTunnel.value = true;
    try {
        const result = await crm("stopNgrokTunnel");
        applyNgrokTunnel(result.tunnel || null);
        setNotice("Ngrok tunnel stopped.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        stoppingNgrokTunnel.value = false;
    }
}

function applySettingsToForms(nextSettings) {
    if (!nextSettings) return;
    cloudForm.apiVersion = nextSettings.cloud?.apiVersion || "v26.0";
    cloudForm.metaAppId = nextSettings.cloud?.metaAppId || "";
    cloudForm.wabaId = nextSettings.cloud?.wabaId || "";
    cloudForm.phoneNumberId = nextSettings.cloud?.phoneNumberId || "";
    cloudForm.publicUrl = nextSettings.webhook?.publicUrl || "";
    manualForm.phoneNumber = nextSettings.manual?.phoneNumber || "";
    manualForm.defaultMessage = nextSettings.manual?.defaultMessage || "Hello, I would like to chat with you.";
    if (!editingAccountName.value) syncAccountNameForm(nextSettings);
    if (!quickChat.message) quickChat.message = manualForm.defaultMessage;
}

function syncAccountNameForm(nextSettings = settings.value) {
    accountNameForm.name = nextSettings?.businessProfile?.accountName || "";
}

async function startEditingAccountName() {
    syncAccountNameForm();
    editingAccountName.value = true;
    await nextTick();
    accountNameInput.value?.focus();
    accountNameInput.value?.select();
}

function cancelAccountNameEdit() {
    syncAccountNameForm();
    editingAccountName.value = false;
}

async function saveAccountName() {
    if (!canSaveAccountName.value) return;
    savingAccountName.value = true;
    try {
        const result = await crm("saveSettings", {
            businessProfile: {
                accountName: accountNameForm.name,
            },
        });
        settings.value = result.settings;
        syncAccountNameForm(result.settings);
        editingAccountName.value = false;
        setNotice("Account name updated.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        savingAccountName.value = false;
    }
}

async function saveSettings() {
    savingSettings.value = true;
    try {
        const result = await crm("saveSettings", {
            mode: "cloud_api",
            cloud: { ...cloudForm },
            manual: { ...manualForm },
            webhook: { publicUrl: cloudForm.publicUrl },
        });
        settings.value = result.settings;
        applySettingsToForms(result.settings);
        cloudForm.accessToken = "";
        cloudForm.appSecret = "";
        cloudForm.webhookVerifyToken = "";
        await loadWebhookHealth({ silent: true });
        setNotice("WhatsApp settings saved.", "success");
        return true;
    } catch (err) {
        setNotice(err.message, "error");
        return false;
    } finally {
        savingSettings.value = false;
    }
}

async function ensureMetaAppIdForImageTemplateSubmission() {
    if (templateForm.headerType !== "image") return true;
    if (savedMetaAppId.value && (!formMetaAppId.value || formMetaAppId.value === savedMetaAppId.value)) return true;
    if (!formMetaAppId.value) {
        activeTab.value = "setup";
        setNotice("Enter the Meta App ID in WhatsApp CRM setup, save settings, then submit the image template again.", "error");
        return false;
    }
    const saved = await saveSettings();
    return Boolean(saved && savedMetaAppId.value);
}

async function testConnection() {
    testingConnection.value = true;
    try {
        await saveSettings();
        const result = await crm("testConnection");
        settings.value = result.settings;
        setNotice(result.success ? "Connection test passed." : result.error, result.success ? "success" : "error");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        testingConnection.value = false;
    }
}

async function checkWebhookCallback() {
    checkingWebhook.value = true;
    try {
        const result = await crm("checkWebhookReachability");
        if (result.settings) {
            settings.value = result.settings;
            applySettingsToForms(result.settings);
        }
        webhookHealth.value = result.webhookHealth || webhookHealth.value;
        setNotice(
            result.reachable ? "Public webhook callback is reachable." : (result.error || "Public webhook callback check failed."),
            result.reachable ? "success" : "error"
        );
    } catch (err) {
        if (err.settings) settings.value = err.settings;
        if (err.webhookHealth) webhookHealth.value = err.webhookHealth;
        setNotice(err.message, "error");
    } finally {
        checkingWebhook.value = false;
    }
}

async function sendLocalWebhookTest() {
    sendingWebhookTest.value = true;
    try {
        const result = await crm("sendWebhookTestMessage", { ...webhookTest });
        webhookHealth.value = result.webhookHealth || webhookHealth.value;
        await refreshLiveInbox({ messages: result.messages || [], silent: true });
        setNotice("Inbound webhook test added a CRM message.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        sendingWebhookTest.value = false;
    }
}

async function sendTestMessage() {
    sendingTest.value = true;
    try {
        await crm("sendMessage", {
            to: testMessage.to,
            body: testMessage.body,
            test: true,
            allowOutsideWindow: true,
        });
        setNotice("Test message accepted by API.", "success");
        await refreshAfterMessage();
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        sendingTest.value = false;
    }
}

async function updateBusinessProfilePicture(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const filePath = window.electronAPI?.getFilePath?.(file) || file.path || "";
    if (!filePath) {
        setNotice("Profile photo update needs the desktop file picker.", "error");
        event.target.value = "";
        return;
    }
    if (!isSupportedImage(file)) {
        setNotice("Choose a JPG or PNG profile photo.", "error");
        event.target.value = "";
        return;
    }
    if (file.size > MAX_REPLY_IMAGE_BYTES) {
        setNotice("Choose a profile photo under 5 MB.", "error");
        event.target.value = "";
        return;
    }

    updatingProfilePicture.value = true;
    try {
        const result = await crm("updateBusinessProfilePicture", {
            filePath,
            fileName: file.name,
            mimeType: file.type,
        });
        settings.value = result.settings;
        setNotice("Business profile photo updated.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        updatingProfilePicture.value = false;
        event.target.value = "";
    }
}

async function loadConversations(options = {}) {
    const silent = options?.silent === true;
    const autoSelect = options?.autoSelect !== false;
    const preserveSelected = options?.preserveSelected === true;
    if (!silent) loadingConversations.value = true;
    try {
        const result = await crm("getConversations", { ...conversationFilters });
        conversations.value = result.conversations || [];
        const knownConversationIds = new Set(conversations.value.map((conversation) => conversation.id).filter(Boolean));
        selectedConversationIds.value = selectedConversationIds.value.filter((id) => knownConversationIds.has(id));
        if (selectedConversationId.value && !preserveSelected && !conversations.value.some((conversation) => conversation.id === selectedConversationId.value)) {
            selectedConversationId.value = "";
            messages.value = [];
            notes.value = [];
        }
        if (autoSelect && !selectedConversationId.value && conversations.value.length) {
            await selectConversation(conversations.value[0].id);
        }
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        if (!silent) loadingConversations.value = false;
    }
}

async function selectConversation(id) {
    selectedConversationId.value = id;
    await loadMessages();
    await loadConversations();
}

async function loadMessages(options = {}) {
    if (!selectedConversationId.value) return;
    const silent = options?.silent === true;
    if (!silent) loadingMessages.value = true;
    try {
        const result = await crm("getMessages", { conversationId: selectedConversationId.value });
        messages.value = result.messages || [];
        notes.value = result.notes || [];
        await nextTick();
        scrollMessagesToEnd();
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        if (!silent) loadingMessages.value = false;
    }
}

function absoluteMediaUrl(url) {
    if (!url) return "";
    if (/^(https?:|blob:|data:)/i.test(url)) return url;
    return `${whatsappApiBaseUrl.value}${url.startsWith("/") ? url : `/${url}`}`;
}

function messageMediaUrl(message) {
    const media = message?.media;
    if (!media) return "";
    if (media.localUrl) return absoluteMediaUrl(media.localUrl);
    const key = media.localId || message.id || media.id;
    return key ? `${whatsappApiBaseUrl.value}/api/whatsapp/media/${encodeURIComponent(key)}` : "";
}

function canPreviewImage(message) {
    return (message?.type === "image" || message?.media?.mediaType === "image") && messageMediaUrl(message) && !mediaErrors[message.id];
}

function canPreviewVideo(message) {
    return (message?.type === "video" || message?.media?.mediaType === "video") && messageMediaUrl(message) && !mediaErrors[message.id];
}

function markMediaError(message) {
    if (message?.id) mediaErrors[message.id] = true;
}

function mediaIcon(message) {
    const type = message?.media?.mediaType || message?.type || "";
    if (type === "image") return "image";
    if (type === "video") return "video";
    if (type === "audio") return "audio";
    if (type === "document") return "file";
    if (type === "sticker") return "sticker";
    return "paperclip";
}

function mediaStatusText(message) {
    return message?.media?.downloadError || message?.media?.filename || message?.media?.mimeType || `${message?.type || "Media"} unavailable`;
}

function messageStatusLabel(message = {}) {
    const status = cleanDisplayText(message.status).toLowerCase();
    const labels = {
        queued: "Queued",
        accepted: "API accepted",
        sent: "Confirmed by WhatsApp",
        delivered: "Delivered",
        read: "Read",
        failed: "Failed",
    };
    return labels[status] || cleanDisplayText(message.status).replace(/_/g, " ") || "Pending";
}

function isOutboundAccepted(message = {}) {
    return message?.direction === "outbound" && cleanDisplayText(message.status).toLowerCase() === "accepted";
}

function primaryDeliveryReason(deliveryDiagnostics = {}) {
    return cleanDisplayText(deliveryDiagnostics.reason || deliveryDiagnostics.reasons?.[0]?.text);
}

function messageDeliveryReason(message = {}) {
    if (!isOutboundAccepted(message)) return "";
    return primaryDeliveryReason(message.deliveryDiagnostics);
}

function messageStatusTone(message = {}) {
    const status = cleanDisplayText(message.status).toLowerCase();
    if (status === "failed") return "failed";
    if (status === "delivered" || status === "read") return "delivered";
    if (status === "sent") return "sent";
    if (status === "accepted") return "accepted";
    return "pending";
}

function normalSendErrorMessage(err) {
    const message = err?.message || "WhatsApp message failed.";
    if (/24[-\s]?hour|customer[-\s]?service|re-engagement|131047/i.test(message)) {
        if (/approved template/i.test(message)) return message;
        return `${message} Use an approved template to start or reopen the conversation.`;
    }
    return message;
}

function conversationRecipientPhone(conversation = {}) {
    return normalizePhone(
        conversation.phone ||
        conversation.whatsappId ||
        conversation.contact?.phone ||
        conversation.contact?.whatsappId
    );
}

function conversationRecipientUserId(conversation = {}) {
    return normalizeWhatsAppUserId(
        conversation.userId ||
        conversation.parentUserId ||
        conversation.contact?.userId ||
        conversation.contact?.parentUserId
    );
}

function conversationRecipientPayload(conversation = {}) {
    return {
        to: conversationRecipientPhone(conversation),
        recipient: conversationRecipientUserId(conversation),
    };
}

function conversationDisplayId(conversation = {}) {
    return (
        conversation.phone ||
        conversation.whatsappId ||
        conversation.contact?.phone ||
        conversation.contact?.whatsappId ||
        conversation.userId ||
        conversation.contact?.userId ||
        conversation.parentUserId ||
        conversation.contact?.parentUserId ||
        ""
    );
}

function conversationDisplayName(conversation = {}) {
    return conversation.contact?.name || conversation.title || conversationDisplayId(conversation) || "selected chat";
}

function conversationPreviewText(conversation = {}) {
    const direction = cleanDisplayText(conversation.lastMessageDirection).toLowerCase();
    if (direction === "outbound") {
        return messageStatusLabel({ status: conversation.lastMessageStatus || "accepted" });
    }
    return cleanDisplayText(conversation.lastMessagePreview) || "No message preview";
}

function shouldShowMessageMedia(message = {}) {
    return Boolean(message.media);
}

function primaryMessageText(message = {}) {
    const body = String(message?.body || "").trim();
    if (message?.media && body === `[${message.type}]`) return "";
    return body;
}

function displayMessageText(message = {}) {
    const body = primaryMessageText(message);
    if (body) return body;
    if (message?.direction === "outbound") return messageStatusLabel(message);
    return "";
}

function isStatusOnlyMessageText(message = {}) {
    return message?.direction === "outbound" && !primaryMessageText(message);
}

function isSupportedImage(file) {
    const name = String(file?.name || "").toLowerCase();
    return ["image/jpeg", "image/png"].includes(file?.type) || /\.(jpe?g|png)$/.test(name);
}

function revokeReplyMediaPreview() {
    if (replyMediaPreviewUrl.value) URL.revokeObjectURL(replyMediaPreviewUrl.value);
    replyMediaPreviewUrl.value = "";
}

function selectReplyMedia(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const mediaItem = campaignMediaItemFromFile(file);
    if (!mediaItem) {
        setNotice("Choose a JPG/PNG image, MP4/3GP video, or supported document file.", "error");
        event.target.value = "";
        return;
    }
    const limitError = campaignMediaSizeError(mediaItem);
    if (limitError) {
        setNotice(limitError, "error");
        event.target.value = "";
        return;
    }

    revokeReplyMediaPreview();
    replyMedia.value = mediaItem;
    if (mediaItem.mediaType === "image" || mediaItem.mediaType === "video") {
        replyMediaPreviewUrl.value = URL.createObjectURL(file);
    }
}

function clearReplyMedia() {
    replyMedia.value = null;
    revokeReplyMediaPreview();
    if (replyMediaInput.value) replyMediaInput.value.value = "";
}

function insertEmoji(emoji) {
    const textarea = composerInputRef.value;
    const text = String(emoji || "");
    if (!textarea) {
        composer.value += text;
        return;
    }

    const start = textarea.selectionStart ?? composer.value.length;
    const end = textarea.selectionEnd ?? start;
    composer.value = `${composer.value.slice(0, start)}${text}${composer.value.slice(end)}`;
    nextTick(() => {
        textarea.focus();
        const nextPosition = start + text.length;
        textarea.setSelectionRange(nextPosition, nextPosition);
    });
}

async function sendReply() {
    if (!selectedConversation.value || (!composer.value.trim() && !replyMedia.value)) return;
    if (!canUseInAppMessaging.value) {
        setNotice("Connect WhatsApp Cloud API to send from this app.", "error");
        return;
    }
    if (replyMediaLimitError.value) {
        setNotice(replyMediaLimitError.value, "error");
        return;
    }
    sendingMessage.value = true;
    try {
        const media = replyMedia.value;
        const recipient = conversationRecipientPayload(selectedConversation.value);
        await crm("sendMessage", {
            conversationId: selectedConversation.value.id,
            contactId: selectedConversation.value.contactId,
            to: recipient.to,
            recipient: recipient.recipient,
            body: composer.value,
            mediaPath: media?.path,
            mediaType: media?.mediaType,
            mediaFilename: media?.name,
            mediaMimeType: media?.mimeType,
        });
        composer.value = "";
        clearReplyMedia();
        emojiPickerOpen.value = false;
        await refreshAfterMessage();
    } catch (err) {
        setNotice(normalSendErrorMessage(err), "error");
    } finally {
        sendingMessage.value = false;
    }
}

function clearConversationSelection() {
    selectedConversationIds.value = [];
    clearBulkMedia();
    bulkSendProgress.sent = 0;
    bulkSendProgress.failed = 0;
    bulkSendProgress.total = 0;
}

async function openBulkMediaPicker() {
    try {
        if (window.electronAPI?.openMediaDialog) {
            const paths = await window.electronAPI.openMediaDialog();
            if (Array.isArray(paths) && paths.length) addBulkMediaItems(paths.map(campaignMediaItemFromPath), "Selected");
            return;
        }
        bulkMediaInput.value?.click();
    } catch (err) {
        setNotice(err.message, "error");
    }
}

function handleBulkMediaSelect(event) {
    const files = Array.from(event.target.files || []);
    addBulkMediaItems(files.map(campaignMediaItemFromFile), "Selected");
    event.target.value = "";
}

function addBulkMediaItems(items = [], verb = "Added") {
    const normalized = items.filter(Boolean);
    const skipped = items.length - normalized.length;
    const existing = new Set(bulkMediaFiles.value.map((file) => String(file.path || "").toLowerCase()));
    const sizeErrors = [];
    let added = 0;

    for (const item of normalized) {
        const key = String(item.path || "").toLowerCase();
        if (!key || existing.has(key)) continue;
        existing.add(key);
        bulkMediaFiles.value.push(item);
        const sizeError = campaignMediaSizeError(item);
        if (sizeError) sizeErrors.push(sizeError);
        added += 1;
    }

    if (sizeErrors.length) {
        setNotice(sizeErrors[0], "error");
    } else if (added) {
        setNotice(`${verb} ${added} attachment${added === 1 ? "" : "s"}.`, "success");
    } else if (skipped) {
        setNotice("Choose JPG/PNG images, MP4/3GP videos, or supported document files only.", "error");
    }
}

function removeBulkMedia(filePath) {
    const key = String(filePath || "").toLowerCase();
    bulkMediaFiles.value = bulkMediaFiles.value.filter((file) => String(file.path || "").toLowerCase() !== key);
}

function clearBulkMedia() {
    bulkMediaFiles.value = [];
    if (bulkMediaInput.value) bulkMediaInput.value.value = "";
}

function toggleConversationSelection(id) {
    if (!id || bulkSending.value || deletingConversations.value) return;
    selectedConversationIds.value = selectedConversationIds.value.includes(id)
        ? selectedConversationIds.value.filter((item) => item !== id)
        : [...selectedConversationIds.value, id];
}

function toggleAllVisibleConversations(event) {
    if (bulkSending.value || deletingConversations.value) return;
    selectedConversationIds.value = event.target.checked
        ? conversations.value.map((conversation) => conversation.id).filter(Boolean)
        : [];
}

async function deleteSelectedConversations() {
    const ids = Array.from(new Set(selectedConversationIds.value.filter(Boolean)));
    if (!ids.length || bulkSending.value || deletingConversations.value) return;

    const label = ids.length === 1 ? "this chat" : `${ids.length} selected chats`;
    if (!confirm(`Delete ${label}? Messages and notes will be removed, but contacts will stay saved.`)) return;

    deletingConversations.value = true;
    const removedSelectedConversation = ids.includes(selectedConversationId.value);
    try {
        const result = await crm("removeConversations", { ids });
        selectedConversationIds.value = selectedConversationIds.value.filter((id) => !ids.includes(id));
        clearBulkMedia();
        if (removedSelectedConversation) {
            selectedConversationId.value = "";
            messages.value = [];
            notes.value = [];
        }
        await Promise.all([loadConversations(), loadContacts(), loadAnalytics()]);
        const removed = result.removed || 0;
        setNotice(`Deleted ${removed} chat${removed === 1 ? "" : "s"}. Contacts were kept.`, "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        deletingConversations.value = false;
    }
}

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendBulkConversationTarget(conversation, body, attachments = []) {
    const recipient = conversationRecipientPayload(conversation);
    if (!recipient.to && !recipient.recipient) throw new Error("No valid WhatsApp phone number or user ID.");

    if (!attachments.length) {
        return crm("sendMessage", {
            conversationId: conversation.id,
            contactId: conversation.contactId,
            to: recipient.to,
            recipient: recipient.recipient,
            body,
        });
    }

    const results = [];
    for (let index = 0; index < attachments.length; index += 1) {
        const attachment = attachments[index];
        results.push(await crm("sendMessage", {
            conversationId: conversation.id,
            contactId: conversation.contactId,
            to: recipient.to,
            recipient: recipient.recipient,
            body: index === 0 ? body : "",
            mediaPath: attachment.path,
            mediaType: attachment.mediaType,
            mediaFilename: attachment.name,
            mediaMimeType: attachment.mimeType,
        }));
        if (index < attachments.length - 1) await wait(BULK_ATTACHMENT_DELAY_MS);
    }
    return results;
}

async function sendBulkConversationMessage() {
    if (bulkSending.value) return;
    const body = bulkMessage.value.trim();
    const targets = [...selectedBulkConversations.value];
    const attachments = [...bulkMediaFiles.value];
    if (!canUseInAppMessaging.value) {
        setNotice("Connect WhatsApp Cloud API to send from this app.", "error");
        return;
    }
    if (!targets.length) {
        setNotice("Select at least one chat.", "error");
        return;
    }
    if (!body && !attachments.length) {
        setNotice("Enter a message or attach media/files.", "error");
        return;
    }
    if (bulkMediaLimitErrors.value.length) {
        setNotice(bulkMediaLimitErrors.value[0], "error");
        return;
    }

    bulkSending.value = true;
    bulkSendProgress.sent = 0;
    bulkSendProgress.failed = 0;
    bulkSendProgress.total = targets.length;
    const failed = [];

    try {
        for (let index = 0; index < targets.length; index += 1) {
            const conversation = targets[index];
            try {
                await sendBulkConversationTarget(conversation, body, attachments);
                bulkSendProgress.sent += 1;
            } catch (err) {
                bulkSendProgress.failed += 1;
                failed.push({
                    id: conversation.id,
                    label: conversationDisplayName(conversation),
                    error: normalSendErrorMessage(err),
                });
            }

            if (index < targets.length - 1) await wait(BULK_SEND_DELAY_MS);
        }

        if (failed.length) {
            selectedConversationIds.value = failed.map((item) => item.id);
            const firstFailure = failed[0];
            setNotice(
                `Sent ${bulkSendProgress.sent} of ${bulkSendProgress.total}. ${failed.length} failed; ${firstFailure.label}: ${firstFailure.error}`,
                "error"
            );
        } else {
            bulkMessage.value = "";
            clearConversationSelection();
            setNotice(`Accepted by API for ${targets.length} chat${targets.length === 1 ? "" : "s"}.`, "success");
        }

        await refreshAfterMessage();
    } finally {
        bulkSending.value = false;
    }
}

async function sendSelectedTemplate() {
    if (templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    const template = selectedTemplateSendTemplate.value;
    if (!selectedConversation.value || !template) return;
    if (!canSendSelectedTemplate.value) {
        setNotice(templateSendDisabledReason.value || "Connect WhatsApp Cloud API to send templates from this app.", "error");
        return;
    }
    sendingTemplate.value = true;
    try {
        const recipient = conversationRecipientPayload(selectedConversation.value);
        await crm("sendTemplate", {
            conversationId: selectedConversation.value.id,
            contactId: selectedConversation.value.contactId,
            to: recipient.to,
            recipient: recipient.recipient,
            templateName: template.name,
            language: template.language || templateSend.language || "en_US",
            variables: templateSendVariableValues.value,
            ...templateImagePayload(templateSend.headerImage),
        });
        templateSend.variablesText = "";
        templateSend.headerImage = null;
        await refreshAfterMessage();
        setNotice("Template accepted by API.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        sendingTemplate.value = false;
    }
}

async function refreshAfterMessage() {
    await Promise.all([loadConversations(), loadContacts(), loadCampaigns({ silent: true }), loadAnalytics()]);
    if (selectedConversationId.value) await loadMessages();
}

async function toggleConversationStatus() {
    if (!selectedConversation.value) return;
    await crm("updateConversation", {
        conversationId: selectedConversation.value.id,
        patch: { status: selectedConversation.value.status === "open" ? "closed" : "open" },
    });
    await loadConversations();
}

async function saveConversationPatch() {
    if (!selectedConversation.value) return;
    try {
        await crm("updateConversation", {
            conversationId: selectedConversation.value.id,
            patch: {
                assignedAgent: conversationPatch.assignedAgent,
                tags: conversationPatch.tagsText.split(",").map((item) => item.trim()).filter(Boolean),
                leadStage: conversationPatch.leadStage,
                followUpAt: conversationPatch.followUpAt,
            },
        });
        await Promise.all([loadConversations(), loadContacts()]);
    } catch (err) {
        setNotice(err.message, "error");
    }
}

async function addNote() {
    if (!selectedConversation.value || !noteText.value.trim()) return;
    try {
        await crm("addNote", {
            conversationId: selectedConversation.value.id,
            text: noteText.value,
            author: "Team",
        });
        noteText.value = "";
        await loadMessages();
    } catch (err) {
        setNotice(err.message, "error");
    }
}

function hasContactFilters() {
    return Boolean(
        contactFilters.search.trim() ||
        (contactFilters.leadStage && contactFilters.leadStage !== "all") ||
        contactFilters.tag.trim()
    );
}

async function loadContacts() {
    try {
        const filters = { ...contactFilters };
        const [visibleResult, allResult] = await Promise.all([
            crm("getContacts", filters),
            hasContactFilters() ? crm("getContacts") : Promise.resolve(null),
        ]);
        contacts.value = visibleResult.contacts || [];
        allContacts.value = allResult?.contacts || contacts.value;
        const knownIds = new Set(allContacts.value.map((contact) => contact.id).filter(Boolean));
        selectedContactIds.value = selectedContactIds.value.filter((id) => knownIds.has(id));
    } catch (err) {
        setNotice(err.message, "error");
    }
}

async function saveContact() {
    try {
        await crm("saveContact", {
            ...contactForm,
            tags: contactForm.tagsText.split(",").map((item) => item.trim()).filter(Boolean),
        });
        resetContactForm();
        await Promise.all([loadContacts(), loadConversations(), loadAnalytics()]);
        setNotice("Contact saved.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    }
}

function editContact(contact) {
    contactForm.id = contact.id;
    contactForm.name = contact.name || "";
    contactForm.phone = contact.phone || "";
    contactForm.whatsappId = contact.whatsappId || "";
    contactForm.tagsText = (contact.tags || []).join(", ");
    contactForm.source = contact.source || "manual";
    contactForm.leadStage = contact.leadStage || "New";
    contactForm.followUpAt = contact.followUpAt || "";
}

function resetContactForm() {
    contactForm.id = "";
    contactForm.name = "";
    contactForm.phone = "";
    contactForm.whatsappId = "";
    contactForm.tagsText = "";
    contactForm.source = "manual";
    contactForm.leadStage = "New";
    contactForm.followUpAt = "";
}

async function importContactsFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
        const rows = await readSpreadsheet(file);
        const result = await crm("importContacts", { rows });
        await Promise.all([loadContacts(), loadConversations(), loadAnalytics()]);
        setNotice(`Imported ${result.imported || 0} contacts. Invalid rows: ${result.invalid || 0}.`, "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        event.target.value = "";
    }
}

function readSpreadsheet(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = new Uint8Array(event.target.result);
                const workbook = XLSX.read(data, { type: "array" });
                const sheet = workbook.Sheets[workbook.SheetNames[0]];
                resolve(XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false }));
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
    });
}

function openCampaignImportPicker() {
    campaignImportInput.value?.click();
}

async function handleCampaignImportSelect(event) {
    const file = event.target.files?.[0];
    if (file) await readCampaignImportFile(file);
    event.target.value = "";
}

async function handleCampaignImportDrop(event) {
    campaignImportDragging.value = false;
    const file = Array.from(event.dataTransfer?.files || []).find(isCampaignImportFile);
    if (!file) {
        setNotice("Drop a CSV, XLS, or XLSX file with phone numbers.", "error");
        return;
    }
    await readCampaignImportFile(file);
}

async function readCampaignImportFile(file) {
    try {
        const rows = await readSpreadsheet(file);
        const parsedRows = rows
            .map((row, index) => campaignImportRowFromSpreadsheet(row, index))
            .filter(Boolean);
        campaignImportFileName.value = file.name || "Imported audience";
        campaignImportRows.value = parsedRows;
        campaignImportRangeStart.value = 1;
        campaignImportRangeEnd.value = parsedRows.length || 1;
        if (!parsedRows.length) {
            setNotice("No valid phone numbers were found in that file.", "error");
            return;
        }
        setNotice(`Detected ${parsedRows.length} campaign number${parsedRows.length === 1 ? "" : "s"} from ${campaignImportFileName.value}.`, "success");
    } catch (err) {
        clearCampaignImport();
        setNotice(`Could not read campaign audience file: ${err.message}`, "error");
    }
}

function clearCampaignImport() {
    campaignImportDragging.value = false;
    campaignImportFileName.value = "";
    campaignImportRows.value = [];
    campaignImportRangeStart.value = 1;
    campaignImportRangeEnd.value = 1;
    if (campaignImportInput.value) campaignImportInput.value.value = "";
}

function normalizeCampaignImportRange() {
    if (!campaignImportRows.value.length) {
        campaignImportRangeStart.value = 1;
        campaignImportRangeEnd.value = 1;
        return;
    }
    const lastRow = campaignImportRows.value.length;
    const start = clampInteger(campaignImportRangeStart.value, 1, lastRow, 1);
    const end = clampInteger(campaignImportRangeEnd.value, start, lastRow, lastRow);
    campaignImportRangeStart.value = start;
    campaignImportRangeEnd.value = end;
}

function parseCampaignManualAudience(value) {
    const rows = [];
    const seenPhones = new Set();
    let invalidCount = 0;
    let duplicateCount = 0;

    String(value || "")
        .replace(/\r\n?/g, "\n")
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .forEach((line, lineIndex) => {
            const matches = Array.from(line.matchAll(CAMPAIGN_PHONE_CANDIDATE_REGEX), (match) => match[0]);
            const candidates = matches.length ? matches : line.split(/[;,|\t]+/).map((item) => item.trim()).filter(Boolean);
            let addedFromLine = 0;

            candidates.forEach((candidate, candidateIndex) => {
                const phone = normalizePhone(candidate);
                if (!phone) return;
                if (seenPhones.has(phone)) {
                    duplicateCount += 1;
                    return;
                }
                seenPhones.add(phone);
                rows.push(campaignManualRowFromCandidate({
                    line,
                    candidate,
                    phone,
                    rowNumber: candidateIndex ? `${lineIndex + 1}.${candidateIndex + 1}` : lineIndex + 1,
                    includeName: candidates.length === 1,
                }));
                addedFromLine += 1;
            });

            if (!addedFromLine) invalidCount += 1;
        });

    return { rows, invalidCount, duplicateCount };
}

function campaignManualRowFromCandidate({ line, candidate, phone, rowNumber, includeName }) {
    const leadStage = campaignManualAudience.leadStage || "New";
    const name = includeName ? campaignManualNameFromLine(line, candidate) : "";
    return {
        rowNumber,
        raw: {
            Name: name,
            "Phone Number": phone,
            Source: "manual_input",
            "Lead Stage": leadStage,
            Tags: "manual-campaign",
        },
        phone,
        whatsappId: phone,
        name,
        leadStage,
        source: "manual_input",
        tags: ["manual-campaign"],
    };
}

function campaignManualNameFromLine(line, candidate) {
    const withoutPhone = String(line || "")
        .replace(candidate, " ")
        .replace(/[,:;|()[\]{}<>]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    return normalizePhone(withoutPhone) ? "" : withoutPhone.slice(0, 80);
}

function campaignImportRowFromSpreadsheet(row = {}, index = 0) {
    const phone = normalizePhone(readCampaignImportPhone(row));
    if (!phone) return null;
    const tags = splitTags(readRowValue(row, ["tags", "Tags", "Tag"]));
    return {
        rowNumber: index + 1,
        raw: row,
        phone,
        whatsappId: phone,
        name: cleanDisplayText(readRowValue(row, ["name", "Name", "Full Name", "Customer", "Customer Name", "Contact Name", "Place Name", "Business Name", "Company"])),
        leadStage: cleanDisplayText(readRowValue(row, ["lead_stage", "leadStage", "Lead Stage", "Stage", "Status"])) || "New",
        source: cleanDisplayText(readRowValue(row, ["source", "Source"])) || "campaign_import",
        tags: tags.length ? tags : ["campaign-import"],
    };
}

function campaignContactFromImportRow(row = {}) {
    const imported = {
        id: `campaign_import_${row.rowNumber}_${row.phone}`,
        rowNumber: row.rowNumber,
        raw: row.raw,
        name: row.name,
        phone: row.phone,
        whatsappId: row.whatsappId || row.phone,
        tags: row.tags || [],
        source: row.source || "campaign_import",
        leadStage: row.leadStage || "New",
    };
    const existing = findContactByPhone(imported.phone);
    if (!existing) return imported;

    return {
        ...imported,
        name: imported.name || existing.name || "",
        tags: imported.tags?.length ? imported.tags : (existing.tags || []),
        leadStage: imported.leadStage && imported.leadStage !== "New" ? imported.leadStage : (existing.leadStage || "New"),
        assignedAgent: existing.assignedAgent || "",
        conversationId: existing.conversationId || "",
        lastInboundAt: existing.lastInboundAt || "",
        lastOutboundAt: existing.lastOutboundAt || "",
        existingContactId: existing.id || "",
    };
}

function findContactByPhone(phoneValue) {
    const phone = normalizePhone(phoneValue);
    if (!phone) return null;
    return campaignContactPool.value.find((contact) => normalizePhone(contact.phone || contact.whatsappId) === phone) || null;
}

function readCampaignImportPhone(row = {}) {
    const direct = readRowValue(row, [
        "phone",
        "Phone",
        "Phone Number",
        "Mobile",
        "Mobile Number",
        "WhatsApp",
        "WhatsApp Number",
        "WhatsApp ID",
        "whatsappId",
        "whatsapp_id",
        "Contact Number",
        "Telephone",
        "Tel",
    ]);
    if (direct) return direct;
    return Object.values(row).find((value) => normalizePhone(value)) || "";
}

function readRowValue(row = {}, keys = []) {
    if (!row || typeof row !== "object") return "";
    for (const key of keys) {
        if (cleanDisplayText(row[key])) return row[key];
    }
    const normalizedKeys = new Set(keys.map(normalizeColumnKey));
    for (const [key, value] of Object.entries(row)) {
        if (normalizedKeys.has(normalizeColumnKey(key)) && cleanDisplayText(value)) return value;
    }
    return "";
}

function normalizeColumnKey(value) {
    return cleanDisplayText(value).toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function splitTags(value) {
    return String(value || "")
        .split(/[|,]/)
        .map((item) => item.trim())
        .filter(Boolean);
}

function isCampaignImportFile(file = {}) {
    return /\.(csv|xlsx|xls)$/i.test(file.name || "");
}

function campaignRowsForContactImport() {
    const selectedContactPhones = new Set(campaignSavedSelectedContacts.value.map((contact) =>
        normalizePhone(contact.phone || contact.whatsappId)
    ).filter(Boolean));
    const seenPhones = new Set(selectedContactPhones);

    return [
        ...campaignManualSelectedContacts.value,
        ...campaignImportSelectedContacts.value,
    ].filter((contact) => {
        const phone = normalizePhone(contact.phone || contact.whatsappId);
        if (!phone || seenPhones.has(phone)) return false;
        seenPhones.add(phone);
        return true;
    }).map(campaignContactToRecipientRow);
}

function campaignContactToRecipientRow(contact = {}) {
    const phone = normalizePhone(contact.phone || contact.whatsappId);
    return {
        ...(contact.raw || {}),
        name: contact.name,
        Name: contact.name,
        phone,
        "Phone Number": phone,
        whatsappId: normalizePhone(contact.whatsappId || phone),
        Tags: (contact.tags || []).join(", "),
        Source: contact.source || "campaign_import",
        "Lead Stage": contact.leadStage || "New",
    };
}

async function resolveCampaignContactIdsForSubmit() {
    campaignForm.contactIds = Array.from(new Set(campaignForm.contactIds));
    return campaignForm.contactIds;
}

async function exportContacts(format) {
    try {
        const result = await crm("exportContacts", {
            format,
            ids: selectedContactIds.value,
        });
        if (result.canceled) return;
        const count = result.count || (selectedContactIds.value.length || contacts.value.length);
        const destination = result.filePath ? ` to ${result.filePath}` : "";
        setNotice(`Exported ${count} contact${count === 1 ? "" : "s"}${destination}.`, "success");
    } catch (err) {
        setNotice(err.message, "error");
    }
}

async function removeContactsByIds(ids) {
    const uniqueIds = Array.from(new Set((ids || []).filter(Boolean)));
    if (!uniqueIds.length) return;
    const label = uniqueIds.length === 1 ? "this contact" : `${uniqueIds.length} selected contacts`;
    const historyLabel = uniqueIds.length === 1 ? "its conversation history" : "their conversation histories";
    if (!confirm(`Delete ${label} and ${historyLabel}?`)) return;

    try {
        const result = await crm("removeContacts", { ids: uniqueIds });
        selectedContactIds.value = selectedContactIds.value.filter((id) => !uniqueIds.includes(id));
        if (uniqueIds.includes(contactForm.id)) resetContactForm();
        if (selectedConversation.value && uniqueIds.includes(selectedConversation.value.contactId)) {
            selectedConversationId.value = "";
            messages.value = [];
            notes.value = [];
        }
        await Promise.all([loadContacts(), loadConversations(), loadAnalytics()]);
        const removed = result.removed || 0;
        setNotice(`Deleted ${removed} contact${removed === 1 ? "" : "s"}.`, "success");
    } catch (err) {
        setNotice(err.message, "error");
    }
}

async function removeSelectedContacts() {
    await removeContactsByIds(selectedContactIds.value);
}

async function removeContact(contact) {
    await removeContactsByIds([contact.id]);
}

function toggleContact(id) {
    selectedContactIds.value = selectedContactIds.value.includes(id)
        ? selectedContactIds.value.filter((item) => item !== id)
        : [...selectedContactIds.value, id];
}

function toggleAllContacts(event) {
    selectedContactIds.value = event.target.checked ? contacts.value.map((contact) => contact.id) : [];
}

async function loadTemplates() {
    try {
        const result = await crm("getTemplates");
        templates.value = result.templates || [];
    } catch (err) {
        setNotice(err.message, "error");
    }
}

async function syncTemplatesFromMeta() {
    syncingTemplates.value = true;
    try {
        const result = await crm("syncTemplatesFromMeta");
        templates.value = result.templates || [];
        if (result.settings) {
            settings.value = result.settings;
            applySettingsToForms(result.settings);
        }
        const synced = Number(result.synced || 0);
        setNotice(`Synced ${synced} Meta template${synced === 1 ? "" : "s"}.`, "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        syncingTemplates.value = false;
    }
}

async function submitTemplateToMeta() {
    if (templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    if (!templateForm.name.trim()) {
        setNotice("Template name is required.", "error");
        return;
    }
    if (!templateForm.body.trim()) {
        setNotice("Template body is required.", "error");
        return;
    }
    if (!isValidMetaTemplateName(templateForm.name)) {
        setNotice('Use the exact Meta template identifier, for example "business_app"; it must start with a lowercase letter and only use lowercase letters, numbers, and underscores.', "error");
        return;
    }
    if (!isValidMetaTemplateLanguageCode(templateForm.language)) {
        setNotice('Use a Meta language code such as "en_US" for English.', "error");
        return;
    }
    if (templateBodyCharacters.value > WHATSAPP_TEMPLATE_BODY_MAX_CHARS) {
        setNotice(`Template body is ${templateBodyCharacters.value} characters. Shorten it to ${WHATSAPP_TEMPLATE_BODY_MAX_CHARS} characters or less before submitting to Meta.`, "error");
        return;
    }
    if (templateForm.category === "authentication") {
        setNotice("Authentication templates need Meta's OTP format. Choose Marketing or Utility here.", "error");
        return;
    }
    if (templateForm.headerType === "image" && !templateForm.headerImage) {
        setNotice("Choose a JPG or PNG header image before submitting to Meta.", "error");
        return;
    }
    const imageSizeError = templateImageSizeError(templateForm.headerImage);
    if (imageSizeError) {
        setNotice(imageSizeError, "error");
        return;
    }
    if (!(await ensureMetaAppIdForImageTemplateSubmission())) return;
    submittingTemplate.value = true;
    try {
        const result = await crm("submitTemplateToMeta", {
            ...templateForm,
            language: normalizedTemplateLanguage.value,
            variables: normalizedTemplateVariableLabels.value,
            headerType: templateForm.headerType,
            ...templateImagePayload(templateForm.headerImage),
        });
        templates.value = result.templates || (result.template ? [result.template, ...templates.value] : templates.value);
        if (result.settings) {
            settings.value = result.settings;
            applySettingsToForms(result.settings);
        }
        if (result.template) editTemplate(result.template);
        const status = cleanDisplayText(result.template?.status || result.meta?.status || "pending").toLowerCase();
        const message = status === "approved"
            ? "Template approved by Meta and saved."
            : "Template submitted to Meta for review. Sync Meta or keep webhooks running to update approval status.";
        setNotice(message, status === "approved" ? "success" : "warning");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        submittingTemplate.value = false;
    }
}

async function saveTemplate() {
    if (templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    if (!templateForm.name.trim()) {
        setNotice("Template name is required.", "error");
        return;
    }
    if (!templateForm.body.trim()) {
        setNotice("Template body is required.", "error");
        return;
    }
    if (templateForm.status === "approved" && !isValidMetaTemplateName(templateForm.name)) {
        setNotice('Use the exact Meta template identifier, for example "business_app"; it must start with a lowercase letter and only use lowercase letters, numbers, and underscores.', "error");
        return;
    }
    if (!isValidMetaTemplateLanguageCode(templateForm.language)) {
        setNotice('Use a Meta language code such as "en_US" for English.', "error");
        return;
    }
    if (templateBodyCharacters.value > WHATSAPP_TEMPLATE_BODY_MAX_CHARS) {
        setNotice(`Template body is ${templateBodyCharacters.value} characters. Shorten it to ${WHATSAPP_TEMPLATE_BODY_MAX_CHARS} characters or less.`, "error");
        return;
    }
    const imageSizeError = templateImageSizeError(templateForm.headerImage);
    if (imageSizeError) {
        setNotice(imageSizeError, "error");
        return;
    }
    try {
        await crm("saveTemplate", {
            ...templateForm,
            language: normalizedTemplateLanguage.value,
            variables: normalizedTemplateVariableLabels.value,
            headerType: templateForm.headerType,
            clearTemplateHeaderImage: templateForm.headerType === "image" && !templateForm.headerImage,
            ...templateImagePayload(templateForm.headerImage),
            localDraft: templateForm.status !== "approved",
        });
        resetTemplateForm();
        await loadTemplates();
        setNotice("Template saved.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    }
}

function resetTemplateForm() {
    templateForm.id = "";
    templateForm.name = "";
    templateForm.language = "en_US";
    templateForm.category = "marketing";
    templateForm.status = "draft";
    templateForm.headerType = "none";
    templateForm.headerImage = null;
    templateForm.body = "";
    templateForm.variablesText = "";
}

function applyTemplatePreset(preset = {}) {
    if (templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    templateForm.id = "";
    templateForm.name = preset.name || "";
    templateForm.language = preset.language || "en_US";
    templateForm.category = preset.category || "marketing";
    templateForm.status = preset.status || "draft";
    templateForm.headerType = "none";
    templateForm.headerImage = null;
    templateForm.body = preset.body || "";
    templateForm.variablesText = (preset.variables || []).join(", ");
}

function editTemplate(template = {}) {
    if (templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    templateForm.id = template.id || "";
    templateForm.name = template.name || "";
    templateForm.language = template.language || "en_US";
    templateForm.category = template.category || "marketing";
    templateForm.status = template.status || "draft";
    templateForm.headerType = templateHasImageHeader(template) ? "image" : "none";
    templateForm.headerImage = templateDefaultHeaderImage(template);
    templateForm.body = template.body || "";
    templateForm.variablesText = (template.variables || []).join(", ");
}

function useTemplateForCampaign(template = {}) {
    if (templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    campaignForm.templateName = template.name || "";
    campaignForm.language = template.language || "en_US";
    setCampaignTemplateFromSelection();
    activeTab.value = "campaigns";
}

async function openNewNumbersCampaign() {
    activeTab.value = "campaigns";
    if (templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }

    setCampaignMode("template");
    if (!selectedCampaignTemplate.value && approvedTemplates.value.length) {
        const template = approvedTemplates.value[0];
        campaignForm.templateName = template.name || "";
        campaignForm.language = template.language || "en_US";
        setCampaignTemplateFromSelection();
    }

    await nextTick();
    campaignManualAudienceInput.value?.focus?.();

    if (!canUseInAppMessaging.value) {
        setNotice("Connect WhatsApp Cloud API before launching messages to new numbers.", "warning");
    } else if (!approvedTemplates.value.length) {
        setNotice("Sync or add an approved Meta template before sending to new numbers.", "warning");
    } else {
        setNotice("Paste the new numbers, review the template, then launch the campaign.", "success");
    }
}

async function loadCampaigns(options = {}) {
    try {
        const result = await crm("getCampaigns");
        campaigns.value = result.campaigns || [];
    } catch (err) {
        if (!options.silent) setNotice(err.message, "error");
    }
}

function setCampaignTemplateFromSelection(event) {
    const template = templateFromSelectEvent(event) ||
        findTemplateByNameLanguage(campaignForm.templateName, campaignForm.language, approvedTemplates.value);
    if (template?.language) campaignForm.language = template.language;
    campaignForm.variablesText = defaultTemplateVariableValues(template);
    campaignForm.templateHeaderImage = null;
}

function setCampaignMode(mode) {
    if (mode === "template" && templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    campaignForm.mode = mode === "message" ? "message" : "template";
    if (campaignForm.mode === "template" && !campaignForm.templateName && approvedTemplates.value.length) {
        const template = approvedTemplates.value[0];
        campaignForm.templateName = template.name || "";
        campaignForm.language = template.language || "en_US";
        setCampaignTemplateFromSelection();
    }
}

async function openCampaignMediaPicker() {
    try {
        if (window.electronAPI?.openMediaDialog) {
            const paths = await window.electronAPI.openMediaDialog();
            if (Array.isArray(paths) && paths.length) addCampaignMediaItems(paths.map(campaignMediaItemFromPath), "Selected");
            return;
        }
        campaignMediaInput.value?.click();
    } catch (err) {
        setNotice(err.message, "error");
    }
}

function handleCampaignMediaSelect(event) {
    const files = Array.from(event.target.files || []);
    const items = files.map(campaignMediaItemFromFile);
    addCampaignMediaItems(items, "Selected");
    event.target.value = "";
}

function campaignMediaItemFromFile(file) {
    const filePath = window.electronAPI?.getFilePath?.(file) || file.path || "";
    if (!filePath) return null;
    const mimeType = campaignMimeType(file.type || file.name) || campaignMimeType(file.name);
    const mediaType = inferCampaignMediaType(mimeType || file.type || file.name) || inferCampaignMediaType(file.name);
    if (!mediaType) return null;
    return {
        path: filePath,
        name: file.name || mediaFileName(filePath),
        mediaType,
        mimeType,
        size: Number(file.size || 0),
    };
}

function campaignMediaItemFromPath(input) {
    const source = typeof input === "string" ? { path: input } : (input || {});
    const pathValue = String(source.path || source.filePath || source.localPath || "").trim();
    if (!pathValue) return null;
    const name = source.name || source.filename || mediaFileName(pathValue);
    const mimeType = campaignMimeType(source.mimeType || source.type) || campaignMimeType(name);
    const mediaType = source.mediaType || inferCampaignMediaType(mimeType || name) || inferCampaignMediaType(name);
    if (!mediaType) return null;
    return {
        path: pathValue,
        name,
        mediaType,
        mimeType,
        size: Number(source.size || 0),
    };
}

function templateHasImageHeader(template = {}) {
    const type = cleanDisplayText(template?.header?.type || template?.headerType).toLowerCase();
    return type === "image";
}

function templateImageItemFromStoredMedia(media = null) {
    if (!media) return null;
    const pathValue = String(media.path || media.filePath || media.localPath || "").trim();
    const name = media.name || media.filename || media.fileName || mediaFileName(pathValue) || "template-header.jpg";
    const mimeType = campaignMimeType(media.mimeType || media.type || name) || "image/jpeg";
    return {
        path: pathValue,
        name,
        mediaType: "image",
        mimeType,
        size: Number(media.size || 0),
        id: cleanDisplayText(media.id || media.mediaId),
        url: cleanDisplayText(media.url || media.link || media.mediaUrl),
        localId: cleanDisplayText(media.localId),
        localUrl: cleanDisplayText(media.localUrl),
        source: cleanDisplayText(media.source),
    };
}

function templateDefaultHeaderImage(template = {}) {
    if (!templateHasImageHeader(template)) return null;
    return templateImageItemFromStoredMedia(template?.header?.media);
}

function templateImageItemFromFile(file) {
    if (!file || !isSupportedImage(file)) return null;
    const filePath = window.electronAPI?.getFilePath?.(file) || file.path || "";
    if (!filePath) return null;
    return {
        path: filePath,
        name: file.name || mediaFileName(filePath),
        mediaType: "image",
        mimeType: campaignMimeType(file.type || file.name) || campaignMimeType(file.name) || "image/jpeg",
        size: Number(file.size || 0),
    };
}

function templateImageItemFromPath(input) {
    const item = campaignMediaItemFromPath(input);
    return item?.mediaType === "image" ? item : null;
}

function templateImagePayload(item = null) {
    if (!item) return {};
    if (item.path) {
        return {
            templateHeaderImagePath: item.path,
            templateHeaderImageFilename: item.name,
            templateHeaderImageMimeType: item.mimeType,
        };
    }
    return {
        templateHeaderMedia: {
            id: item.id || "",
            url: item.url || "",
            localId: item.localId || "",
            localUrl: item.localUrl || "",
            filename: item.name || "",
            mimeType: item.mimeType || "image/jpeg",
            size: item.size || 0,
            source: item.source || "",
        },
    };
}

function templateImageLabel(item = null, fallback = "No image selected") {
    if (!item) return fallback;
    return item.name || item.filename || item.url || item.id || item.localId || "Template image";
}

function templateImageSizeError(item = null) {
    if (!item?.size || item.size <= CAMPAIGN_IMAGE_MAX_BYTES) return "";
    return `${templateImageLabel(item, "Image")} is ${formatBytes(item.size)}. WhatsApp image uploads must be ${formatBytes(CAMPAIGN_IMAGE_MAX_BYTES)} or smaller.`;
}

function templateImageMetaLabel(item = null) {
    if (!item) return `JPG or PNG - max ${formatBytes(CAMPAIGN_IMAGE_MAX_BYTES)}`;
    const error = templateImageSizeError(item);
    if (error) return `Too large - ${formatBytes(item.size)} / max ${formatBytes(CAMPAIGN_IMAGE_MAX_BYTES)}`;
    return `${item.mimeType || "image"}${item.size ? ` - ${formatBytes(item.size)}` : ""}`;
}

async function pickTemplateImageFromDialog(assign) {
    try {
        if (window.electronAPI?.openMediaDialog) {
            const result = await window.electronAPI.openMediaDialog();
            const item = (Array.isArray(result) ? result : [])
                .map(templateImageItemFromPath)
                .find(Boolean);
            if (!item) {
                setNotice("Choose a JPG or PNG image.", "error");
                return;
            }
            assign(item);
            const sizeError = templateImageSizeError(item);
            setNotice(sizeError || "Template image selected.", sizeError ? "error" : "success");
            return;
        }
        assign(null, { openNativeInput: true });
    } catch (err) {
        setNotice(err.message, "error");
    }
}

function assignTemplateImageFromFile(event, assign) {
    const file = event.target.files?.[0];
    const item = templateImageItemFromFile(file);
    event.target.value = "";
    if (!item) {
        setNotice("Choose a JPG or PNG image.", "error");
        return;
    }
    assign(item);
    const sizeError = templateImageSizeError(item);
    setNotice(sizeError || "Template image selected.", sizeError ? "error" : "success");
}

async function openTemplateFormHeaderImagePicker() {
    await pickTemplateImageFromDialog((item, options = {}) => {
        if (options.openNativeInput) templateHeaderImageInput.value?.click();
        else templateForm.headerImage = item;
    });
}

function handleTemplateFormHeaderImageSelect(event) {
    assignTemplateImageFromFile(event, (item) => {
        templateForm.headerImage = item;
    });
}

function clearTemplateFormHeaderImage() {
    templateForm.headerImage = null;
}

async function openTemplateSendHeaderImagePicker() {
    await pickTemplateImageFromDialog((item, options = {}) => {
        if (options.openNativeInput) templateSendHeaderImageInput.value?.click();
        else templateSend.headerImage = item;
    });
}

function handleTemplateSendHeaderImageSelect(event) {
    assignTemplateImageFromFile(event, (item) => {
        templateSend.headerImage = item;
    });
}

function clearTemplateSendHeaderImage() {
    templateSend.headerImage = null;
}

async function openQuickChatTemplateImagePicker() {
    await pickTemplateImageFromDialog((item, options = {}) => {
        if (options.openNativeInput) quickChatTemplateImageInput.value?.click();
        else quickChat.templateHeaderImage = item;
    });
}

function handleQuickChatTemplateImageSelect(event) {
    assignTemplateImageFromFile(event, (item) => {
        quickChat.templateHeaderImage = item;
    });
}

function clearQuickChatTemplateImage() {
    quickChat.templateHeaderImage = null;
}

async function openCampaignTemplateImagePicker() {
    await pickTemplateImageFromDialog((item, options = {}) => {
        if (options.openNativeInput) campaignTemplateImageInput.value?.click();
        else campaignForm.templateHeaderImage = item;
    });
}

function handleCampaignTemplateImageSelect(event) {
    assignTemplateImageFromFile(event, (item) => {
        campaignForm.templateHeaderImage = item;
    });
}

function clearCampaignTemplateImage() {
    campaignForm.templateHeaderImage = null;
}

function addCampaignMediaItems(items = [], verb = "Added") {
    const normalized = items.filter(Boolean);
    const skipped = items.length - normalized.length;
    const existing = new Set(campaignForm.mediaFiles.map((file) => String(file.path || "").toLowerCase()));
    const sizeErrors = [];
    let added = 0;
    for (const item of normalized) {
        const key = String(item.path || "").toLowerCase();
        if (!key || existing.has(key)) continue;
        existing.add(key);
        campaignForm.mediaFiles.push(item);
        const sizeError = campaignMediaSizeError(item);
        if (sizeError) sizeErrors.push(sizeError);
        added += 1;
    }
    if (sizeErrors.length) {
        setNotice(sizeErrors[0], "error");
    } else if (added) {
        setNotice(`${verb} ${added} campaign attachment${added === 1 ? "" : "s"}.`, "success");
    } else if (skipped) {
        setNotice("Choose JPG/PNG images, MP4/3GP videos, or supported document files only.", "error");
    }
}

function removeCampaignMedia(filePath) {
    const key = String(filePath || "").toLowerCase();
    campaignForm.mediaFiles = campaignForm.mediaFiles.filter((file) => String(file.path || "").toLowerCase() !== key);
}

function clearCampaignMedia() {
    campaignForm.mediaFiles = [];
    if (campaignMediaInput.value) campaignMediaInput.value.value = "";
}

function mediaFileName(filePath) {
    return String(filePath || "").split(/[\\/]/).filter(Boolean).pop() || "media";
}

function campaignMediaMaxBytes(mediaType) {
    if (mediaType === "image") return CAMPAIGN_IMAGE_MAX_BYTES;
    if (mediaType === "video") return CAMPAIGN_VIDEO_MAX_BYTES;
    if (mediaType === "document") return CAMPAIGN_DOCUMENT_MAX_BYTES;
    return 0;
}

function campaignMediaSizeError(file) {
    const mediaType = file?.mediaType || "";
    const bytes = Number(file?.size || 0);
    const maxBytes = campaignMediaMaxBytes(mediaType);
    if (!bytes || !maxBytes || bytes <= maxBytes) return "";
    const label = file?.name || "Campaign media";
    return `${label} is ${formatBytes(bytes)}. WhatsApp ${mediaType} uploads must be ${formatBytes(maxBytes)} or smaller.`;
}

function campaignMediaMetaLabel(file) {
    const error = campaignMediaSizeError(file);
    if (error) {
        return `Too large - ${formatBytes(file?.size)} / max ${formatBytes(campaignMediaMaxBytes(file?.mediaType))}`;
    }
    return `${file?.mediaType || "media"}${file?.size ? ` - ${formatBytes(file.size)}` : ""}`;
}

function campaignMediaIcon(file) {
    if (file?.mediaType === "video") return "video";
    if (file?.mediaType === "document") return "file";
    return "image";
}

function inferCampaignMediaType(value) {
    const text = String(value || "").toLowerCase();
    if (/^image\//.test(text) || /\.(jpe?g|png)$/i.test(text)) return "image";
    if (/^(video\/mp4|video\/3gp|video\/3gpp)$/.test(text) || /\.(mp4|3gp)$/i.test(text)) return "video";
    if (
        /^application\/(pdf|msword|vnd\.ms-|zip|x-zip-compressed)/.test(text) ||
        /^text\/(plain|csv)/.test(text) ||
        /\.(pdf|docx?|xlsx?|pptx?|txt|csv|zip)$/i.test(text)
    ) {
        return "document";
    }
    return "";
}

function campaignMimeType(value) {
    const text = String(value || "").toLowerCase();
    if (text === "image/jpg") return "image/jpeg";
    if (text === "image/jpeg" || text === "image/png") return text;
    if (text === "video/3gp") return "video/3gpp";
    if (text === "video/mp4" || text === "video/3gpp") return text;
    if (/^image\/|^video\//.test(text)) return "";
    if (/^application\/|^text\//.test(text)) return text;
    if (/\.jpe?g$/i.test(text)) return "image/jpeg";
    if (/\.png$/i.test(text)) return "image/png";
    if (/\.mp4$/i.test(text)) return "video/mp4";
    if (/\.3gp$/i.test(text)) return "video/3gpp";
    if (/\.pdf$/i.test(text)) return "application/pdf";
    if (/\.doc$/i.test(text)) return "application/msword";
    if (/\.docx$/i.test(text)) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (/\.xls$/i.test(text)) return "application/vnd.ms-excel";
    if (/\.xlsx$/i.test(text)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if (/\.ppt$/i.test(text)) return "application/vnd.ms-powerpoint";
    if (/\.pptx$/i.test(text)) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    if (/\.txt$/i.test(text)) return "text/plain";
    if (/\.csv$/i.test(text)) return "text/csv";
    if (/\.zip$/i.test(text)) return "application/zip";
    return "";
}

function formatBytes(size) {
    const bytes = Number(size || 0);
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

function campaignContentSummary(campaign = {}) {
    if (campaign.mode === "message") {
        const body = String(campaign.messageBody || "").trim();
        const mediaCount = Array.isArray(campaign.mediaAttachments) ? campaign.mediaAttachments.length : 0;
        const label = body || (mediaCount ? "Media message" : "Normal message");
        return `${label.slice(0, 64)}${label.length > 64 ? "..." : ""}${mediaCount ? ` - ${mediaCount} media` : ""}`;
    }
    return `${campaign.templateName || "Template"} - ${campaign.language || "en_US"}`;
}

function setTemplateSendFromSelection(event) {
    if (templatesFeatureDisabled) return;
    const template = templateFromSelectEvent(event) ||
        findTemplateById(templateSend.templateId, approvedTemplates.value) ||
        findTemplateByNameLanguage(templateSend.templateName, templateSend.language, approvedTemplates.value);
    applyTemplateSendTemplate(template);
}

function selectFirstApprovedTemplateForSend() {
    if (templatesFeatureDisabled) return null;
    const selected = selectedTemplateSendTemplate.value;
    if (isTemplateApproved(selected)) {
        applyTemplateSendTemplate(selected);
        return selected;
    }

    const template = approvedTemplates.value[0];
    if (!template) return null;
    applyTemplateSendTemplate(template);
    return template;
}

async function focusTemplateSend() {
    if (templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    selectFirstApprovedTemplateForSend();
    await nextTick();
    templateSendSelectRef.value?.focus?.();
}

function selectValidCampaignContacts() {
    campaignForm.contactIds = campaignContactPool.value
        .filter((contact) =>
            normalizePhone(contact.phone || contact.whatsappId)
        )
        .map((contact) => contact.id);
}

function useSelectedContactsForCampaign() {
    campaignForm.contactIds = Array.from(new Set([...campaignForm.contactIds, ...selectedContactIds.value]));
}

function clearCampaignContacts() {
    campaignForm.contactIds = [];
    clearCampaignManualNumbers();
    clearCampaignImport();
}

function clearCampaignManualNumbers() {
    campaignManualAudience.text = "";
}

function campaignNoReadyRecipientMessage() {
    if (isNormalMessageCampaign.value && campaignAudienceReadiness.value.outsideWindow) {
        return NORMAL_MESSAGE_WINDOW_CLOSED_MESSAGE;
    }
    return "No selected recipients can be scheduled. Check phone numbers.";
}

async function createCampaign() {
    if (isTemplateCampaign.value && templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    if (!campaignForm.contactIds.length && !campaignManualSelectedContacts.value.length && !campaignImportSelectedContacts.value.length) {
        setNotice("Choose at least one campaign recipient.", "error");
        return;
    }
    if (isTemplateCampaign.value && selectedCampaignTemplate.value && !isValidMetaTemplateName(selectedCampaignTemplate.value.name)) {
        setNotice('Use the exact Meta template identifier, for example "business_app"; it must start with a lowercase letter and only use lowercase letters, numbers, and underscores.', "error");
        return;
    }
    if (isTemplateCampaign.value && !isTemplateApproved(selectedCampaignTemplate.value)) {
        setNotice("Choose a template marked Approved in Meta before scheduling.", "error");
        return;
    }
    if (campaignVariableMismatch.value) {
        setNotice("Campaign variables must match the selected template.", "error");
        return;
    }
    if (selectedCampaignTemplateNeedsHeaderImage.value && !campaignTemplateHeaderImageReady.value) {
        setNotice("Select the image for this template header.", "error");
        return;
    }
    if (campaignTemplateHeaderImageSizeError.value) {
        setNotice(campaignTemplateHeaderImageSizeError.value, "error");
        return;
    }
    if (isNormalMessageCampaign.value && campaignMediaLimitErrors.value.length) {
        setNotice(campaignMediaLimitErrors.value[0], "error");
        return;
    }
    if (isNormalMessageCampaign.value && !normalCampaignContentReady.value) {
        setNotice("Enter normal message text or attach media or a document.", "error");
        return;
    }
    if (!campaignReadyRecipientCount.value) {
        setNotice(campaignNoReadyRecipientMessage(), "error");
        return;
    }
    creatingCampaign.value = true;
    try {
        const contactIds = await resolveCampaignContactIdsForSubmit();
        const recipientRows = campaignRowsForContactImport();
        if (!contactIds.length && !recipientRows.length) {
            throw new Error("Choose at least one campaign recipient.");
        }
        const result = await crm("createCampaign", {
            name: campaignForm.name,
            mode: campaignForm.mode,
            templateName: campaignForm.templateName,
            language: campaignForm.language || "en_US",
            variables: splitComma(campaignForm.variablesText),
            ...templateImagePayload(campaignForm.templateHeaderImage),
            messageBody: campaignForm.messageBody,
            mediaFiles: campaignForm.mediaFiles,
            startAt: dateTimeLocalToIso(campaignForm.startAt),
            intervalSeconds: campaignForm.intervalSeconds,
            contactIds,
            recipientRows,
        });
        let launchedCampaign = null;
        if (shouldLaunchCreatedCampaign(result.campaign)) {
            const runResult = await crm("runCampaignNow", { id: result.campaign.id });
            launchedCampaign = runResult.campaign || null;
        }
        await Promise.all([loadCampaigns(), loadContacts(), loadAnalytics()]);
        if (launchedCampaign) {
            setCampaignRunNotice(launchedCampaign, { justCreated: true });
        } else {
            setNotice(`Campaign scheduled for ${shortDate(result.campaign?.startAt)}.`, "success");
        }
        resetCampaignForm();
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        creatingCampaign.value = false;
    }
}

async function runCampaignNow(campaign) {
    if (!campaign?.id) return;
    campaignActionId.value = campaign.id;
    try {
        const result = await crm("runCampaignNow", { id: campaign.id });
        await Promise.all([loadCampaigns(), refreshAfterMessage()]);
        if (result.removed) {
            setNotice("Campaign removed. No queued sends remain.", "success");
            return;
        }
        if (result.busy) {
            setNotice("Campaign is already running.", "success");
            return;
        }
        const updatedCampaign = result.campaign || campaign;
        setCampaignRunNotice(updatedCampaign);
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        campaignActionId.value = "";
    }
}

async function cancelCampaign(campaign) {
    if (!campaign?.id) return;
    const activeCopy = campaignRecipients(campaign).some((recipient) => recipient.status === "sending")
        ? " The message already being sent may still finish, but queued recipients will stop."
        : "";
    if (!confirm(`Stop ${campaign.name}?${activeCopy}`)) return;
    campaignCancelingId.value = campaign.id;
    try {
        await crm("cancelCampaign", { id: campaign.id });
        await loadCampaigns();
        setNotice("Campaign stopped. Queued recipients won't continue.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        campaignCancelingId.value = "";
    }
}

function resetCampaignForm() {
    const template = approvedTemplates.value[0] || {};
    campaignForm.name = "";
    campaignForm.mode = defaultCampaignMode;
    campaignForm.templateName = template.name || "";
    campaignForm.language = template.language || "en_US";
    campaignForm.variablesText = "";
    campaignForm.templateHeaderImage = null;
    campaignForm.messageBody = "";
    clearCampaignMedia();
    campaignForm.startAt = defaultCampaignStart();
    campaignForm.intervalSeconds = 30;
    campaignForm.contactIds = [];
    clearCampaignManualNumbers();
    clearCampaignImport();
}

function uniqueCampaignRows(rows = []) {
    const byId = new Map();
    rows.forEach((campaign, index) => {
        const key = cleanDisplayText(campaign?.id) || `campaign-${index}`;
        const existing = byId.get(key);
        if (!existing || campaignArchiveTime(campaign) >= campaignArchiveTime(existing)) {
            byId.set(key, campaign);
        }
    });
    return Array.from(byId.values());
}

function campaignProgress(campaign) {
    const totals = campaign?.totals || {};
    const total = Number(totals.total || 0);
    if (!total) return 0;
    const finished = campaignAcceptedCount(campaign) + campaignConfirmedSentCount(campaign) + Number(totals.failed || 0) + Number(totals.skipped || 0);
    return Math.max(0, Math.min(100, Math.round((finished / total) * 100)));
}

function campaignRecipients(campaign = {}) {
    return Array.isArray(campaign.recipients) ? campaign.recipients : [];
}

function campaignAcceptedCount(campaign = {}) {
    return campaignRecipients(campaign).filter((recipient) =>
        recipient.status === "accepted" && cleanDisplayText(recipient.messageId)
    ).length;
}

function campaignConfirmedSentCount(campaign = {}) {
    return campaignRecipients(campaign).filter((recipient) =>
        ["sent", "delivered", "read"].includes(recipient.status) && cleanDisplayText(recipient.messageId)
    ).length;
}

function campaignDeliveredCount(campaign = {}) {
    return campaignRecipients(campaign).filter((recipient) =>
        ["delivered", "read"].includes(recipient.status) && cleanDisplayText(recipient.messageId)
    ).length;
}

function campaignUnconfirmedSentCount(campaign = {}) {
    return campaignRecipients(campaign).filter((recipient) =>
        ["sent", "delivered", "read"].includes(recipient.status) && !cleanDisplayText(recipient.messageId)
    ).length;
}

function campaignProblemCount(campaign = {}) {
    return Number(campaign?.totals?.failed || 0) + campaignUnconfirmedSentCount(campaign);
}

function campaignPendingCount(campaign = {}) {
    return Number(campaign?.totals?.scheduled || 0) + Number(campaign?.totals?.sending || 0);
}

function campaignRecipientSummary(campaign = {}) {
    const accepted = campaignAcceptedCount(campaign);
    const confirmed = campaignConfirmedSentCount(campaign);
    const problems = campaignProblemCount(campaign);
    const pending = campaignPendingCount(campaign);
    return `${accepted} API accepted, ${confirmed} confirmed, ${problems} retry, ${pending} pending`;
}

function campaignWaitingReason(campaign = {}) {
    const campaignError = cleanDisplayText(campaign.error);
    if (campaignError) return campaignError;
    const recipient = campaignRecipients(campaign).find((item) =>
        cleanDisplayText(item.status).toLowerCase() === "accepted" &&
        primaryDeliveryReason(item.deliveryDiagnostics)
    );
    return recipient ? primaryDeliveryReason(recipient.deliveryDiagnostics) : "";
}

function campaignRecipientStatusLabel(recipient = {}) {
    const status = cleanDisplayText(recipient.status).toLowerCase();
    const labels = {
        scheduled: "Scheduled",
        sending: "Sending",
        accepted: "API accepted",
        sent: "Confirmed by WhatsApp",
        delivered: "Delivered",
        read: "Read",
        failed: "Needs retry",
        skipped: "Skipped",
    };
    return labels[status] || status.replace(/_/g, " ") || "Unknown";
}

function campaignRecipientStatusDate(recipient = {}) {
    const status = cleanDisplayText(recipient.status).toLowerCase();
    if (status === "failed") return recipient.failedAt || recipient.acceptedAt || recipient.sentAt || recipient.scheduledAt || "";
    if (status === "read") return recipient.readAt || recipient.deliveredAt || recipient.sentAt || recipient.acceptedAt || "";
    if (status === "delivered") return recipient.deliveredAt || recipient.sentAt || recipient.acceptedAt || "";
    if (status === "sent") return recipient.sentAt || recipient.acceptedAt || "";
    if (status === "accepted") return recipient.acceptedAt || "";
    return recipient.scheduledAt || "";
}

function campaignRecipientReason(recipient = {}) {
    return cleanDisplayText(recipient.error) || primaryDeliveryReason(recipient.deliveryDiagnostics);
}

function isCampaignRecipientWaitingReason(recipient = {}) {
    return Boolean(!cleanDisplayText(recipient.error) && primaryDeliveryReason(recipient.deliveryDiagnostics));
}

function isScheduledCampaignInQueue(campaign = {}) {
    const status = cleanDisplayText(campaign.status).toLowerCase();
    if (status === "canceled") return false;
    return ["scheduled", "running"].includes(status) || campaignPendingCount(campaign) > 0;
}

function campaignQueueTime(campaign = {}) {
    const candidate = nextCampaignTime(campaign) || campaign.startAt || campaign.updatedAt || campaign.createdAt || "";
    const timestamp = new Date(candidate).getTime();
    return Number.isFinite(timestamp) ? timestamp : Number.MAX_SAFE_INTEGER;
}

function campaignArchiveTime(campaign = {}) {
    const candidate = campaign.updatedAt || campaign.completedAt || campaign.canceledAt || campaign.createdAt || campaign.startAt || "";
    const timestamp = new Date(candidate).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
}

function compareCampaignByNextSend(a, b) {
    const delta = campaignQueueTime(a) - campaignQueueTime(b);
    if (delta) return delta;
    return cleanDisplayText(a.name).localeCompare(cleanDisplayText(b.name));
}

function compareCampaignByRecentUpdate(a, b) {
    const delta = campaignArchiveTime(b) - campaignArchiveTime(a);
    if (delta) return delta;
    return cleanDisplayText(a.name).localeCompare(cleanDisplayText(b.name));
}

function nextCampaignTime(campaign) {
    const next = (campaign?.recipients || [])
        .filter((recipient) => recipient.status === "scheduled" && recipient.scheduledAt)
        .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))[0];
    return next?.scheduledAt || "";
}

function nextCampaignLabel(campaign) {
    const next = nextCampaignTime(campaign);
    if (next) return shortDate(next);
    if (campaignAcceptedCount(campaign)) return "Awaiting delivery";
    if (canRunCampaign(campaign)) return "Needs retry";
    if (["completed", "completed_with_errors"].includes(campaign?.status)) return "Complete";
    if (campaign?.status === "canceled") return "Canceled";
    return "Not scheduled";
}

function canRunCampaign(campaign) {
    return Boolean(
        campaign &&
        (
            (["scheduled", "running"].includes(campaign.status) && (campaign.totals?.scheduled || 0) > 0) ||
            (campaign.status === "completed_with_errors" && campaignProblemCount(campaign) > 0) ||
            (campaign.status === "completed" && campaignUnconfirmedSentCount(campaign) > 0)
        )
    );
}

function campaignRunLabel(campaign) {
    if (campaign?.status === "completed" && campaignUnconfirmedSentCount(campaign)) return "Retry unsent";
    return campaign?.status === "completed_with_errors" ? "Retry failed" : "Start now";
}

function canCancelCampaign(campaign) {
    return campaign && ["scheduled", "running"].includes(campaign.status);
}

function campaignRunBusy(campaign) {
    return Boolean(
        campaign?.id &&
        (
            campaignActionId.value === campaign.id ||
            campaignCancelingId.value === campaign.id ||
            campaignRemovingId.value === campaign.id
        )
    );
}

function campaignStopBusy(campaign) {
    return Boolean(
        campaign?.id &&
        (
            campaignCancelingId.value === campaign.id ||
            campaignRemovingId.value === campaign.id
        )
    );
}

async function removeCampaign(campaign) {
    if (!campaign?.id) return;
    const pending = campaignPendingCount(campaign);
    const sending = campaignRecipients(campaign).some((recipient) => recipient.status === "sending");
    const stopCopy = pending
        ? sending
            ? " This will stop queued sends; the message already being sent may still finish."
            : " This will stop pending sends for it."
        : "";
    if (!confirm(`Remove ${campaign.name || "this campaign"} from previous campaigns?${stopCopy}`)) return;

    campaignRemovingId.value = campaign.id;
    try {
        const result = await crm("removeCampaign", { id: campaign.id });
        await Promise.all([loadCampaigns(), loadAnalytics()]);
        const removed = result.removed || 0;
        const stopSuffix = result.stopped ? " Queued sends stopped." : "";
        setNotice(`Removed ${removed} campaign${removed === 1 ? "" : "s"}.${stopSuffix}`, "success");
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        campaignRemovingId.value = "";
    }
}

async function loadAutomationRules() {
    try {
        const result = await crm("getAutomationRules");
        automationRules.value = (result.rules || []).map((rule) => ({
            ...rule,
            keywordsText: (rule.keywords || []).join(", "),
        }));
    } catch (err) {
        setNotice(err.message, "error");
    }
}

async function saveAutomationRules() {
    if (automationFeatureDisabled) {
        setComingSoonNotice("Automations");
        return;
    }
    try {
        const rules = automationRules.value.map((rule) => ({
            ...rule,
            keywords: String(rule.keywordsText || "").split(",").map((item) => item.trim()).filter(Boolean),
        }));
        await crm("saveAutomationRules", { rules });
        await loadAutomationRules();
        setNotice("Automation rules saved.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    }
}

async function loadAnalytics() {
    try {
        const result = await crm("getAnalytics", { ...analyticsFilters });
        analytics.value = result.analytics || {};
    } catch (err) {
        setNotice(err.message, "error");
    }
}

async function loadApiUsage(options = {}) {
    loadingApiUsage.value = !options.cachedOnly;
    try {
        const result = await crm("getApiUsage", {
            days: apiUsageFilters.days,
            cachedOnly: Boolean(options.cachedOnly),
        });
        apiUsage.value = result.apiUsage || null;
        if (!options.cachedOnly && apiUsage.value?.status === "error") {
            setNotice(apiUsage.value.error || "Meta API usage is unavailable.", "error");
        } else if (!options.cachedOnly) {
            setNotice("API limits and usage refreshed.", "success");
        }
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        loadingApiUsage.value = false;
    }
}

async function refreshApiUsage() {
    await loadApiUsage();
}

async function copyText(text, successMessage) {
    const value = String(text || "");
    if (!value) return;
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(value);
        } else {
            const textarea = document.createElement("textarea");
            textarea.value = value;
            textarea.setAttribute("readonly", "");
            textarea.style.position = "fixed";
            textarea.style.opacity = "0";
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand("copy");
            textarea.remove();
        }
        setNotice(successMessage, "success");
    } catch (_) {
        setNotice("Clipboard is unavailable.", "error");
    }
}

async function copySelectedPhone() {
    const identity = conversationDisplayId(selectedConversation.value);
    await copyText(identity, normalizePhone(identity) ? "Phone number copied." : "WhatsApp user ID copied.");
}

async function copyPublicWebhookUrl() {
    await copyText(effectiveWebhookHealth.value.publicUrl, "Public webhook URL copied.");
}

async function copyLocalWebhookUrl() {
    await copyText(effectiveWebhookHealth.value.localUrl, "Local webhook URL copied.");
}

async function copyNgrokPublicUrl() {
    await copyText(ngrokTunnel.value?.publicUrl || "", "Ngrok tunnel URL copied.");
}

async function copyNgrokWebhookUrl() {
    await copyText(ngrokTunnel.value?.webhookUrl || "", "Ngrok webhook URL copied.");
}

function resetQuickChatForm() {
    quickChat.phone = "";
    quickChat.name = "";
    quickChat.leadStage = "New";
    quickChat.assignedAgent = "";
    quickChat.followUpAt = "";
    quickChat.tagsText = "";
    quickChat.message = manualForm.defaultMessage || "";
    applyQuickChatTemplate(approvedTemplates.value[0] || null);
}

async function openQuickChat() {
    if (!quickChat.message) quickChat.message = manualForm.defaultMessage || "";
    if (!selectedQuickChatTemplate.value && approvedTemplates.value.length) {
        applyQuickChatTemplate(approvedTemplates.value[0]);
    }
    isQuickChatOpen.value = true;
    await nextTick();
    quickChatPhoneInputRef.value?.focus?.();
}

function closeQuickChat() {
    isQuickChatOpen.value = false;
}

async function toggleQuickChat() {
    if (isQuickChatOpen.value) {
        closeQuickChat();
        return;
    }
    await openQuickChat();
}

function resetConversationFilters(options = {}) {
    conversationFilters.search = "";
    conversationFilters.status = "all";
    conversationFilters.unreadOnly = false;
    conversationFilters.assignedAgent = "";
    conversationFilters.tag = "";
    conversationFilters.leadStage = "all";
    if (options?.reload !== false) loadConversations();
}

function toggleUnreadOnly() {
    conversationFilters.unreadOnly = !conversationFilters.unreadOnly;
    loadConversations();
}

function conversationInputFromContact(contact = {}) {
    return {
        contactId: contact.id || contact.contactId || "",
        name: contact.name || contact.title || "",
        phone: contact.phone || contact.whatsappId || "",
        whatsappId: contact.whatsappId || contact.phone || "",
        tags: Array.isArray(contact.tags) ? contact.tags : splitComma(contact.tags || contact.tagsText),
        source: contact.source || "manual",
        leadStage: contact.leadStage || "New",
        followUpAt: contact.followUpAt || "",
        assignedAgent: contact.assignedAgent || "",
    };
}

async function openEnsuredConversation(result, draftMessage = "") {
    const conversation = result?.conversation;
    if (!conversation?.id) throw new Error("CRM conversation was not returned.");

    resetConversationFilters({ reload: false });
    activeTab.value = "inbox";
    selectedConversationId.value = conversation.id;
    await loadConversations({ silent: true });
    if (!conversations.value.some((item) => item.id === conversation.id)) {
        conversations.value = [conversation, ...conversations.value];
    }
    selectedConversationId.value = conversation.id;
    await loadMessages();
    composer.value = draftMessage || "";
    emojiPickerOpen.value = false;
    clearReplyMedia();
    await nextTick();
    composerInputRef.value?.focus?.();
}

async function startChatForContact(contact, message) {
    try {
        const result = await crm("ensureConversation", conversationInputFromContact(contact));
        const draftMessage = message !== undefined ? message : (manualForm.defaultMessage || "");
        await openEnsuredConversation(result, draftMessage);
        if (!canUseInAppMessaging.value) {
            setNotice("Chat opened. Connect WhatsApp Cloud API to send from the CRM composer.", "success");
        } else {
            setNotice("Chat opened in CRM.", "success");
        }
        return true;
    } catch (err) {
        setNotice(err.message, "error");
        return false;
    }
}

async function startSelectedContactChat() {
    const contact = contacts.value.find((item) => selectedContactIds.value.includes(item.id));
    if (contact) await startChatForContact(contact);
}

function setQuickChatTemplateFromSelection(event) {
    if (templatesFeatureDisabled) return;
    const template = templateFromSelectEvent(event) ||
        findTemplateById(quickChat.templateId, approvedTemplates.value) ||
        findTemplateByNameLanguage(quickChat.templateName, quickChat.templateLanguage, approvedTemplates.value);
    applyQuickChatTemplate(template);
}

function quickChatContactInput() {
    const phone = normalizePhone(quickChat.phone);
    if (!phone) throw new Error("A valid WhatsApp phone number is required.");
    return {
        name: String(quickChat.name || "").trim(),
        phone,
        whatsappId: phone,
        leadStage: quickChat.leadStage || "New",
        assignedAgent: String(quickChat.assignedAgent || "").trim(),
        followUpAt: quickChat.followUpAt || "",
        tags: splitComma(quickChat.tagsText),
        source: "manual",
    };
}

async function openQuickChatConversation({ sendTemplate = false } = {}) {
    if (startingChat.value) return;
    let contactInput;
    try {
        contactInput = quickChatContactInput();
    } catch (err) {
        setNotice(err.message, "error");
        await openQuickChat();
        return;
    }
    if (sendTemplate && templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    if (sendTemplate && !canSendQuickChatTemplate.value) {
        setNotice(quickChatTemplateDisabledReason.value || "Choose an approved template to send from New Chat.", "error");
        return;
    }
    startingChat.value = true;
    try {
        const result = await crm("ensureConversation", conversationInputFromContact(contactInput));
        await openEnsuredConversation(result, String(quickChat.message || "").trim());
        if (sendTemplate) {
            const template = selectedQuickChatTemplate.value;
            await crm("sendTemplate", {
                conversationId: result.conversation.id,
                contactId: result.contact?.id || result.conversation.contactId,
                to: contactInput.phone,
                templateName: template.name,
                language: template.language || quickChat.templateLanguage || "en_US",
                variables: quickChatTemplateVariableValues.value,
                ...templateImagePayload(quickChat.templateHeaderImage),
            });
            await refreshAfterMessage();
            setNotice("Template accepted by API and chat opened.", "success");
        } else if (!canUseInAppMessaging.value) {
            setNotice("Chat opened. Connect WhatsApp Cloud API to send from the CRM composer.", "success");
        } else {
            setNotice("Chat opened in CRM.", "success");
        }
        closeQuickChat();
        resetQuickChatForm();
    } catch (err) {
        setNotice(err.message, "error");
    } finally {
        startingChat.value = false;
    }
}

async function startQuickChat() {
    await openQuickChatConversation();
}

async function startQuickChatWithTemplate() {
    if (templatesFeatureDisabled) {
        setComingSoonNotice("Templates");
        return;
    }
    await openQuickChatConversation({ sendTemplate: true });
}

function clearContactFilters() {
    contactFilters.search = "";
    contactFilters.leadStage = "all";
    contactFilters.tag = "";
    loadContacts();
}

function splitComma(value) {
    return String(value || "").split(",").map((item) => item.trim()).filter(Boolean);
}

function cleanDisplayText(value) {
    return String(value ?? "").trim();
}

function cleanTemplateBodyText(value) {
    return String(value ?? "")
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((line) => line.replace(/[ \t]+$/g, ""))
        .join("\n")
        .trim();
}

function templateLanguageAliasKey(value) {
    return cleanDisplayText(value)
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

function normalizeTemplateLanguageInput(value, fallback = "en_US") {
    const raw = cleanDisplayText(value || fallback);
    const alias = templateLanguageAliases.get(templateLanguageAliasKey(raw));
    if (alias) return alias;

    const text = raw.replace(/-/g, "_");
    const locale = text.match(/^([A-Za-z]{2,3})_([A-Za-z]{2})$/);
    if (locale) return `${locale[1].toLowerCase()}_${locale[2].toUpperCase()}`;
    if (/^[A-Za-z]{2,3}$/.test(text)) return text.toLowerCase();
    return text || fallback;
}

function isValidMetaTemplateLanguageCode(value) {
    return /^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(normalizeTemplateLanguageInput(value));
}

function customerServiceWindowState(value = {}) {
    const meta = value?.customerServiceWindow || {};
    if (typeof meta.active === "boolean") {
        return {
            active: meta.active,
            lastInboundAt: meta.lastInboundAt || value?.lastInboundAt || "",
            expiresAt: meta.expiresAt || "",
            requiresTemplate: meta.requiresTemplate !== undefined ? Boolean(meta.requiresTemplate) : !meta.active,
        };
    }

    const lastInboundAt = value?.lastInboundAt || "";
    const lastInboundMs = new Date(lastInboundAt || "").getTime();
    const ageMs = Date.now() - lastInboundMs;
    const active = Number.isFinite(lastInboundMs) && ageMs >= 0 && ageMs <= CUSTOMER_SERVICE_WINDOW_MS;
    return {
        active,
        lastInboundAt,
        expiresAt: Number.isFinite(lastInboundMs) ? new Date(lastInboundMs + CUSTOMER_SERVICE_WINDOW_MS).toISOString() : "",
        requiresTemplate: !active,
    };
}

function isTemplateApproved(template) {
    return Boolean(
        template &&
        cleanDisplayText(template.status).toLowerCase() === "approved" &&
        template.localDraft !== true &&
        isValidMetaTemplateName(template.name)
    );
}

function isValidMetaTemplateName(value) {
    const name = cleanDisplayText(value);
    return Boolean(name && META_TEMPLATE_NAME_PATTERN.test(name));
}

function isMetaSyncedTemplate(template = {}) {
    return Boolean(template.source === "meta" || template.metaTemplateId || template.metaSyncedAt);
}

function templateMetaStateLabel(template = {}) {
    if (!isValidMetaTemplateName(template.name)) return "Invalid Meta name";
    if (template.localDraft) return "local draft";
    if (cleanDisplayText(template.status).toLowerCase() === "approved") {
        return isMetaSyncedTemplate(template) ? "Meta synced" : "Manual approved record";
    }
    return "local draft";
}

function findTemplateById(id, rows = templates.value) {
    const templateId = cleanDisplayText(id);
    if (!templateId) return null;
    return (Array.isArray(rows) ? rows : []).find((template) => cleanDisplayText(template.id) === templateId) || null;
}

function findTemplateByNameLanguage(name, language, rows = templates.value) {
    const templateName = cleanDisplayText(name).toLowerCase();
    const templateLanguage = normalizeTemplateLanguageInput(language || "en_US").toLowerCase();
    if (!templateName) return null;
    return rows.find((template) =>
        cleanDisplayText(template.name).toLowerCase() === templateName &&
        normalizeTemplateLanguageInput(template.language || "en_US").toLowerCase() === templateLanguage
    ) || null;
}

function templateFromSelectEvent(event) {
    const option = event?.target?.selectedOptions?.[0];
    const id = option?.dataset?.templateId || event?.target?.value || "";
    const language = option?.dataset?.language || "";
    const name = option?.dataset?.templateName || event?.target?.value || "";
    return findTemplateById(id) ||
        findTemplateByNameLanguage(name, language) ||
        null;
}

function applyTemplateSendTemplate(template = null) {
    if (!template) {
        templateSend.templateId = "";
        templateSend.templateName = "";
        templateSend.language = "en_US";
        templateSend.variablesText = "";
        templateSend.headerImage = null;
        return;
    }
    templateSend.templateId = template.id || "";
    templateSend.templateName = template.name || "";
    templateSend.language = template.language || "en_US";
    templateSend.variablesText = defaultTemplateVariableValues(template);
    templateSend.headerImage = null;
}

function applyQuickChatTemplate(template = null) {
    if (!template) {
        quickChat.templateId = "";
        quickChat.templateName = "";
        quickChat.templateLanguage = "en_US";
        quickChat.templateVariablesText = "";
        quickChat.templateHeaderImage = null;
        return;
    }
    quickChat.templateId = template.id || "";
    quickChat.templateName = template.name || "";
    quickChat.templateLanguage = template.language || "en_US";
    quickChat.templateVariablesText = defaultTemplateVariableValues(template);
    quickChat.templateHeaderImage = null;
}

function templateBodyParameterCount(body = "") {
    const text = String(body || "");
    const numberedIndexes = [];
    const namedTokens = [];
    text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_match, rawToken) => {
        const token = cleanDisplayText(rawToken);
        if (/^\d+$/.test(token)) {
            const index = Number(token);
            if (Number.isInteger(index) && index > 0) numberedIndexes.push(index);
        } else if (token) {
            namedTokens.push(token.toLowerCase());
        }
        return "";
    });
    if (numberedIndexes.length) return Math.max(...numberedIndexes);
    return new Set(namedTokens).size;
}

function templateBodyCharacterCount(body = "") {
    return Array.from(cleanTemplateBodyText(body)).length;
}

function expectedTemplateVariableCount(template = {}) {
    const bodyCount = templateBodyParameterCount(template.body);
    if (bodyCount) return bodyCount;
    return Array.isArray(template.variables) ? template.variables.map(cleanDisplayText).filter(Boolean).length : 0;
}

function defaultTemplateVariableName(index) {
    return ["customer_name", "phone", "stage"][index] || `variable_${index + 1}`;
}

function normalizeTemplateVariableLabels(body = "", labels = []) {
    const bodyCount = templateBodyParameterCount(body);
    const cleaned = (Array.isArray(labels) ? labels : []).map(cleanDisplayText).filter(Boolean);
    if (!bodyCount) return cleaned;
    const bodyNames = [];
    let hasNumbered = false;
    String(body || "").replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_match, rawToken) => {
        const token = cleanDisplayText(rawToken);
        if (/^\d+$/.test(token)) {
            hasNumbered = true;
        } else if (token) {
            const normalized = token.replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").toLowerCase();
            if (normalized && !bodyNames.includes(normalized)) bodyNames.push(normalized);
        }
        return "";
    });
    if (bodyNames.length && !hasNumbered) return bodyNames;
    return Array.from({ length: bodyCount }, (_item, index) =>
        cleaned[index] || bodyNames[index] || defaultTemplateVariableName(index)
    );
}

function defaultTemplateVariableValues(template = {}) {
    const expected = expectedTemplateVariableCount(template);
    if (!expected) return "";
    const labels = Array.isArray(template?.variables) ? template.variables.map(cleanDisplayText).filter(Boolean) : [];
    const values = Array.from({ length: expected }, (_item, index) => `{{${labels[index] || defaultTemplateVariableName(index)}}}`);
    return values.join(", ");
}

function displayVariableValue(value, fallback) {
    const text = cleanDisplayText(value);
    if (!text) return fallback;
    return text.replace(/^\{\{\s*/, "").replace(/\s*\}\}$/, "").replace(/_/g, " ");
}

function renderTemplatePreview(body, values = [], fallback = "No preview available.") {
    const text = cleanDisplayText(body);
    if (!text) return fallback;
    const namedIndexes = new Map();
    let nextIndex = 1;
    return text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_match, rawToken) => {
        const token = cleanDisplayText(rawToken);
        const index = /^\d+$/.test(token)
            ? Number(token)
            : (() => {
                const key = token.toLowerCase();
                if (!namedIndexes.has(key)) {
                    namedIndexes.set(key, nextIndex);
                    nextIndex += 1;
                }
                return namedIndexes.get(key);
            })();
        return displayVariableValue(values[index - 1] || token, `variable ${index}`);
    });
}

function automationRuleTypeLabel(rule = {}) {
    const type = cleanDisplayText(rule.type).replace(/_/g, " ").toLowerCase();
    if (type === "away hours") return "Away-hours reply";
    if (type === "keyword") return "Keyword reply";
    if (type === "greeting") return "Greeting reply";
    return "Automation reply";
}

function automationHourLabel(value, fallback) {
    const hour = Number.isFinite(Number(value)) ? Number(value) : fallback;
    return `${Math.max(0, Math.min(24, Math.round(hour)))}:00`;
}

function automationCooldownLabel(minutes) {
    const value = Math.max(0, Number(minutes || 0));
    if (!value) return "No cooldown";
    if (value < 60) return `${value} min cooldown`;
    const hours = value / 60;
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hr cooldown`;
}

function automationRuleDetailChips(rule = {}) {
    const chips = [];
    if (rule.type === "keyword") {
        const keywords = cleanDisplayText(rule.keywordsText || (rule.keywords || []).join(", "));
        chips.push(`Keywords: ${keywords || "None"}`);
    }
    if (rule.type === "away_hours") {
        chips.push(`Hours: ${automationHourLabel(rule.startHour, 9)} to ${automationHourLabel(rule.endHour, 18)}`);
    }
    chips.push(automationCooldownLabel(rule.minMinutesBetweenReplies));
    if (rule.oncePerContact) chips.push("Once per contact");
    return chips;
}

function formatInterval(value) {
    const seconds = Math.max(0, Number(value || 0));
    if (!seconds) return "Not set";
    if (seconds < 60) return `${seconds} sec`;
    const minutes = seconds / 60;
    if (minutes < 60) return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} min`;
    const hours = minutes / 60;
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hr`;
}

function campaignStatusClass(campaign = {}) {
    if (campaignUnconfirmedSentCount(campaign)) return "needs_retry";
    if (typeof campaign === "object" && campaignAcceptedCount(campaign)) return "awaiting_status";
    return cleanDisplayText(campaign.status || campaign) || "unknown";
}

function campaignStatusLabel(campaign = {}) {
    if (typeof campaign === "object" && campaignUnconfirmedSentCount(campaign)) return "needs retry";
    if (typeof campaign === "object" && campaignAcceptedCount(campaign)) return "awaiting delivery";
    return cleanDisplayText(campaign.status || campaign).replace(/_/g, " ") || "unknown";
}

function dateToLocalInput(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
}

function defaultCampaignStart() {
    return dateToLocalInput(new Date());
}

function dateTimeLocalToIso(value) {
    if (!value) return new Date().toISOString();
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toISOString() : new Date().toISOString();
}

function campaignStartTime(value) {
    const date = new Date(dateTimeLocalToIso(value));
    return Number.isFinite(date.getTime()) ? date.getTime() : Date.now();
}

function isCampaignStartImmediate(value, thresholdMs = 5000) {
    return campaignStartTime(value) <= Date.now() + thresholdMs;
}

function shouldLaunchCreatedCampaign(campaign = {}) {
    if (!campaign?.id || !canRunCampaign(campaign)) return false;
    const start = new Date(campaign.startAt || campaign.createdAt || "").getTime();
    return !Number.isFinite(start) || start <= Date.now() + 5000;
}

function setCampaignRunNotice(campaign = {}, { justCreated = false } = {}) {
    const accepted = campaignAcceptedCount(campaign);
    const confirmed = campaignConfirmedSentCount(campaign);
    const pending = campaignPendingCount(campaign);
    const failed = campaignProblemCount(campaign);
    const skipped = Number(campaign?.totals?.skipped || 0);
    const started = justCreated ? "Campaign launched" : "Campaign started";

    if (campaign.status === "canceled") {
        setNotice("Campaign stopped. Queued recipients won't continue.", "success");
        return;
    }
    if (campaign.status === "completed") {
        const acceptedText = accepted ? `${accepted} accepted by API and awaiting delivery status. ` : "";
        setNotice(justCreated
            ? `Campaign launched and completed. ${acceptedText}${confirmed} confirmed by WhatsApp.`
            : `Campaign completed. ${acceptedText}${confirmed} confirmed by WhatsApp.`, "success");
        return;
    }
    if (campaign.status === "completed_with_errors") {
        const problemText = failed
            ? `${failed} recipient${failed === 1 ? "" : "s"} needing retry`
            : `${skipped} skipped recipient${skipped === 1 ? "" : "s"}`;
        setNotice(`${started} but finished with ${problemText}.`, "error");
        return;
    }
    setNotice(`${started}. ${accepted} accepted by API, ${confirmed} confirmed by WhatsApp, ${pending} waiting on campaign pacing.`, "success");
}

function formatApiValue(value, fallback = "Unavailable") {
    if (value === undefined || value === null || value === "") return fallback;
    if (typeof value === "object") return formatGraphUsage(value);
    return String(value);
}

function qualityTone(value) {
    const text = cleanDisplayText(value).toLowerCase();
    if (["green", "healthy", "high"].includes(text)) return "success";
    if (["yellow", "medium", "warning"].includes(text)) return "warning";
    if (["red", "low", "flagged"].includes(text)) return "danger";
    return "neutral";
}

function statusTone(value) {
    const text = cleanDisplayText(value).toLowerCase();
    if (["approved", "connected", "live", "active", "verified"].includes(text)) return "success";
    if (["pending", "review", "limited", "warning"].some((word) => text.includes(word))) return "warning";
    if (["error", "rejected", "disabled", "blocked", "failed", "inactive"].some((word) => text.includes(word))) return "danger";
    return "neutral";
}

function flattenParameters(source = {}, prefix = "", output = {}) {
    if (!source || typeof source !== "object" || Array.isArray(source)) return output;
    for (const [key, value] of Object.entries(source)) {
        const nextKey = prefix ? `${prefix}.${key}` : key;
        if (
            value &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            !(value instanceof Date)
        ) {
            flattenParameters(value, nextKey, output);
        } else {
            output[nextKey] = value;
        }
    }
    return output;
}

function parameterRowsFromObject(source = {}, labels = {}, options = {}) {
    const data = source && typeof source === "object" && !Array.isArray(source) ? source : {};
    const order = Array.isArray(options.order) ? options.order : [];
    const keys = [...new Set([...order, ...Object.keys(data).sort()])]
        .filter((key) => !options.exclude?.includes(key));
    return keys
        .filter((key) =>
            options.includeEmpty ||
            (data[key] !== undefined && data[key] !== null && data[key] !== "")
        )
        .map((key) => ({
            key,
            label: labels[key] || humanizeParameterKey(key),
            value: formatParameterValue(key, data[key]),
        }));
}

function humanizeParameterKey(key) {
    return String(key || "")
        .replace(/\./g, " ")
        .replace(/_/g, " ")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
        .replace(/\bWaba\b/g, "WABA")
        .replace(/\bId\b/g, "ID")
        .replace(/\bApi\b/g, "API");
}

function formatParameterValue(key, value) {
    if (value === undefined || value === null || value === "") return "Unavailable";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "number") return formatApiNumber(value);
    if (Array.isArray(value)) {
        if (!value.length) return "None";
        return value.map((item) => typeof item === "object" ? JSON.stringify(item) : String(item)).join(", ");
    }
    if (typeof value === "object") return formatGraphUsage(value);
    if (/(\.|^)from$|(\.|^)to$|checkedAt$|updatedAt$|createdAt$/i.test(key)) {
        return shortDate(value) || String(value);
    }
    return String(value);
}

function formatLimitTier(value) {
    const text = formatApiValue(value);
    const match = text.match(/^TIER_(\d+)(K?)$/i);
    if (!match) return text;
    const amount = Number(match[1]) * (match[2].toUpperCase() === "K" ? 1000 : 1);
    return Number.isFinite(amount) ? amount.toLocaleString() : text;
}

function formatApiNumber(value) {
    if (value === undefined || value === null || value === "") return "Unavailable";
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return "Unavailable";
    return Number.isInteger(numeric) ? numeric.toLocaleString() : numeric.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

function graphUsageLabel(key) {
    return GRAPH_USAGE_LABELS[key] || humanizeParameterKey(key);
}

function formatGraphUsageType(value) {
    return humanizeParameterKey(value).replace(/\bWhatsapp\b/g, "WhatsApp");
}

function normalizeGraphUsageEntries(value) {
    if (Array.isArray(value)) return value.filter((item) => item && typeof item === "object");
    if (value && typeof value === "object") return [value];
    return [];
}

function formatGraphUsage(value) {
    if (!value || typeof value !== "object") return formatApiValue(value);
    if (Array.isArray(value)) {
        const entries = normalizeGraphUsageEntries(value)
            .map(formatGraphUsage)
            .filter(Boolean)
            .join(" | ");
        return entries || "None";
    }
    const preferred = ["level", "status", "mps", ...Object.keys(GRAPH_USAGE_LABELS)];
    const entries = preferred
        .filter((key) => value[key] !== undefined)
        .map((key) => `${graphUsageLabel(key)}: ${value[key]}`);
    if (entries.length) return entries.join(" | ");
    return JSON.stringify(value);
}

function configuredLabel(configured, source) {
    if (!configured) return "Not configured";
    return source === "env" ? "Env var" : "Stored";
}

function normalizePhone(value) {
    let digits = String(value || "")
        .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
        .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
        .replace(/[^\d]/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    return digits.length >= 7 && digits.length <= 15 ? digits : "";
}

function normalizeWhatsAppUserId(value) {
    const text = String(value || "").trim();
    return /^[A-Za-z]{2}(?:\.ENT)?\.[A-Za-z0-9_-]{1,128}$/.test(text) ? text : "";
}

function clampInteger(value, min, max, fallback) {
    const number = Number(value);
    const lower = Number(min);
    const upper = Number(max);
    const safeFallback = Number.isFinite(Number(fallback)) ? Number(fallback) : lower;
    if (!Number.isFinite(number)) return Math.min(upper, Math.max(lower, Math.round(safeFallback)));
    return Math.min(upper, Math.max(lower, Math.round(number)));
}

function initials(value) {
    const parts = String(value || "WA").trim().split(/\s+/).slice(0, 2);
    return parts.map((part) => part[0]?.toUpperCase() || "").join("") || "WA";
}

function shortDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    return date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function scrollMessagesToEnd() {
    const list = messageListRef.value;
    if (list) list.scrollTop = list.scrollHeight;
}

function setNotice(text, type = "success") {
    notice.text = text || "";
    notice.type = type;
    if (text) {
        setTimeout(() => {
            if (notice.text === text) notice.text = "";
        }, 4500);
    }
}
</script>

<style scoped>
.back-icon {
    border-radius: 50%;
    background-color: #11823b;
    padding: 8px;
    transition: background-color 0.2s ease;
    z-index: 100;
}

.back-icon:hover {
    background-color: #0d6b31;
}

.app-icon {
    width: 1.08em;
    height: 1.08em;
    display: inline-block;
    flex: 0 0 auto;
    vertical-align: -0.16em;
}

.app-icon-spin {
    animation: iconSpin 0.8s linear infinite;
}

.crm-page {
    width: min(1480px, calc(100vw - 32px));
    min-height: 100vh;
    margin: 0 auto;
    padding: 36px 0 80px;
    color: #15202b;
    font-family: "Inter", "Segoe UI", Arial, sans-serif;
}

.crm-header,
.panel,
.conversation-panel,
.chat-panel,
.profile-panel {
    background: rgba(255, 255, 255, 0.94);
    border: 1px solid #dfe7ef;
    border-radius: 8px;
    box-shadow: 0 12px 32px rgba(28, 45, 70, 0.08);
}

.crm-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 24px;
}

.eyebrow {
    color: #157347;
    font-size: 0.78rem;
    font-weight: 800;
    letter-spacing: 0;
    text-transform: uppercase;
}

.crm-header h1 {
    margin: 4px 0;
    color: #0f172a;
    font-size: 2.2rem;
    font-weight: 800;
}

.subtitle,
.section-toolbar p {
    color: #64748b;
}

.status-box {
    min-width: 220px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px;
    border: 1px solid #d8e3ea;
    border-radius: 8px;
    background: #f8fafc;
}

.status-dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #94a3b8;
    flex: 0 0 14px;
}

.status-dot.ok {
    background: #16a34a;
}

.status-dot.testing {
    background: #f59e0b;
}

.status-dot.error {
    background: #dc2626;
}

.status-label {
    font-weight: 800;
}

.status-detail {
    color: #64748b;
    font-size: 0.85rem;
}

.notice {
    margin: 14px 0 0;
    padding: 12px 16px;
    border-radius: 8px;
    font-weight: 700;
}

.notice.success {
    background: #dcfce7;
    color: #166534;
    border: 1px solid #86efac;
}

.notice.error {
    background: #fee2e2;
    color: #991b1b;
    border: 1px solid #fecaca;
}

.notice.warning {
    background: #fef3c7;
    color: #92400e;
    border: 1px solid #fcd34d;
}

.tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 18px 0;
}

.tabs button {
    height: 42px;
    padding: 0 14px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #ffffff;
    color: #334155;
    font-weight: 800;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 8px;
}

.tabs button.active {
    background: #11823b;
    color: #ffffff;
    border-color: #11823b;
}

.panel {
    padding: 22px;
}

.setup-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    gap: 20px;
}

.setup-main,
.setup-side,
.template-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.mode-switch {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
}

.mode-switch button {
    min-height: 72px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #f8fafc;
    color: #1e293b;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    cursor: pointer;
}

.mode-switch button.active {
    border-color: #11823b;
    background: #e9f8ef;
    color: #0f6b33;
}

.form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
}

label,
.test-message-box,
.profile-panel,
.composer,
.template-send {
    display: flex;
    flex-direction: column;
    gap: 7px;
}

label span,
.status-list span,
.profile-facts span {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 800;
    text-transform: uppercase;
}

input,
select,
textarea {
    width: 100%;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #ffffff;
    color: #0f172a;
    padding: 10px 12px;
    font-size: 0.95rem;
    outline: none;
}

textarea {
    resize: vertical;
}

input:focus,
select:focus,
textarea:focus {
    border-color: #11823b;
    box-shadow: 0 0 0 3px rgba(17, 130, 59, 0.14);
}

.span-2 {
    grid-column: span 2;
}

.limited-banner,
.window-warning {
    border: 1px solid #facc15;
    background: #fef9c3;
    color: #854d0e;
    padding: 12px 14px;
    border-radius: 8px;
    font-weight: 700;
}

.link-preview {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 44px;
    gap: 10px;
    align-items: center;
    background: #f8fafc;
    border: 1px dashed #cbd5e1;
    border-radius: 8px;
    padding: 10px;
    color: #475569;
    word-break: break-all;
}

.link-preview button {
    height: 40px;
    border: none;
    border-radius: 8px;
    background: #0f766e;
    color: #ffffff;
}

.action-row,
.toolbar-actions,
.header-actions,
.date-filters,
.filter-row {
    display: flex;
    align-items: center;
    gap: 10px;
}

.primary-btn,
.secondary-btn,
.danger-btn {
    min-height: 40px;
    border: none;
    border-radius: 8px;
    padding: 0 14px;
    font-weight: 800;
    cursor: pointer;
}

.primary-btn {
    background: #11823b;
    color: #ffffff;
}

.secondary-btn {
    background: #e2e8f0;
    color: #1e293b;
}

.danger-btn {
    background: #be123c;
    color: #ffffff;
}

.primary-btn:disabled,
.secondary-btn:disabled,
.danger-btn:disabled,
.quick-replies button:disabled,
.link-preview button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

input:disabled,
select:disabled,
textarea:disabled {
    background: #f1f5f9;
    color: #64748b;
    cursor: not-allowed;
}

.setup-side h3,
.profile-panel h3,
.template-form h3,
.template-row h3 {
    color: #0f172a;
    font-weight: 800;
}

.status-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.status-list p,
.profile-facts p {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    border-bottom: 1px solid #e2e8f0;
}

.status-list strong {
    color: #1e293b;
    text-align: right;
    word-break: break-word;
}

.webhook-health-box {
    display: flex;
    flex-direction: column;
    gap: 12px;
    border-top: 1px solid #e2e8f0;
    padding-top: 14px;
}

.ngrok-tunnel-box {
    display: flex;
    flex-direction: column;
    gap: 12px;
    border-top: 1px solid #e2e8f0;
    padding-top: 14px;
}

.ngrok-form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
}

.ngrok-form-grid input,
.ngrok-form-grid select {
    min-height: 40px;
}

.webhook-health-head,
.webhook-action-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.webhook-health-head > div {
    min-width: 0;
}

.webhook-state {
    margin-top: 4px;
    color: #64748b;
    font-size: 0.8rem;
    font-weight: 850;
    text-transform: uppercase;
}

.webhook-state.ready {
    color: #0f7a4d;
}

.webhook-state.blocked {
    color: #b42318;
}

.webhook-state.checking {
    color: #1d4ed8;
}

.webhook-status-list {
    gap: 6px;
}

.webhook-status-row {
    display: grid !important;
    grid-template-columns: minmax(74px, auto) minmax(0, 1fr) 34px;
    align-items: center !important;
}

.webhook-status-row strong {
    min-width: 0;
    text-align: right;
}

.webhook-status-row button {
    width: 32px;
    height: 32px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #ffffff;
    color: #475569;
    cursor: pointer;
}

.webhook-status-row button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.webhook-issues {
    display: flex;
    flex-direction: column;
    gap: 7px;
}

.webhook-issues p {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr);
    align-items: start;
    gap: 8px;
    margin: 0;
    padding: 9px;
    border: 1px solid #dbe4ee;
    border-radius: 8px;
    background: #f8fafc;
    color: #475569;
    font-size: 0.82rem;
    font-weight: 700;
    line-height: 1.35;
}

.webhook-issues p.error {
    border-color: #fecaca;
    background: #fff5f5;
    color: #b42318;
}

.webhook-issues p.warning {
    border-color: #fde68a;
    background: #fffbeb;
    color: #92400e;
}

.webhook-test-form {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.webhook-test-form textarea {
    grid-column: 1 / -1;
    min-height: 56px;
}

.webhook-action-row {
    align-items: stretch;
}

.webhook-action-row .action-btn {
    flex: 1 1 0;
    min-width: 0;
    justify-content: center;
}

.account-name-box {
    border-top: 1px solid #e2e8f0;
    padding-top: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.account-name-head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 42px;
    align-items: start;
    gap: 10px;
}

.account-name-head h3 {
    margin: 0;
}

.account-name-head p {
    margin: 3px 0 0;
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 700;
}

.account-name-display {
    min-height: 58px;
    border: 1px solid #dbe4ee;
    border-radius: 8px;
    background: #f8fafc;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 3px;
}

.account-name-display strong,
.account-name-display span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.account-name-display strong {
    color: #0f172a;
    font-size: 0.96rem;
    font-weight: 900;
}

.account-name-display span {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 700;
}

.account-name-editor {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    gap: 8px;
}

.account-name-actions {
    display: grid;
    grid-template-columns: repeat(2, 42px);
    gap: 6px;
}

.profile-photo-box {
    border-top: 1px solid #e2e8f0;
    padding-top: 14px;
}

.profile-photo-row {
    display: grid;
    grid-template-columns: 54px minmax(0, 1fr) 42px;
    align-items: center;
    gap: 10px;
}

.profile-photo-preview {
    width: 54px;
    height: 54px;
    border-radius: 50%;
    border: 1px solid #cae7d8;
    background: #e8f5ef;
    color: #0f7047;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
}

.profile-photo-preview img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.profile-photo-preview .app-icon {
    font-size: 1.9rem;
}

.profile-photo-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.profile-photo-copy strong,
.profile-photo-copy span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.profile-photo-copy strong {
    color: #0f172a;
    font-size: 0.9rem;
}

.profile-photo-copy span {
    color: #64748b;
    font-size: 0.78rem;
}

.test-message-box {
    border-top: 1px solid #e2e8f0;
    padding-top: 14px;
}

.check-row,
.switch-row {
    flex-direction: row;
    align-items: center;
}

.check-row input,
.switch-row input {
    width: 18px;
    height: 18px;
}

.inbox-layout {
    display: grid;
    grid-template-columns: 340px minmax(0, 1fr) 320px;
    gap: 16px;
    align-items: stretch;
}

.conversation-panel,
.chat-panel,
.profile-panel {
    min-height: 680px;
    padding: 16px;
}

.filter-stack {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 12px;
}

.conversation-item {
    width: 100%;
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr);
    gap: 10px;
    padding: 12px;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #ffffff;
    color: #0f172a;
    cursor: pointer;
    text-align: left;
    margin-bottom: 8px;
}

.conversation-item.active {
    border-color: #11823b;
    background: #f0fdf4;
}

.avatar {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: #dbeafe;
    color: #1d4ed8;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 900;
}

.conversation-copy {
    min-width: 0;
}

.conversation-top {
    display: flex;
    justify-content: space-between;
    gap: 8px;
}

.conversation-top strong,
.conversation-copy p {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.conversation-top span,
.message-meta,
.notes-list span {
    color: #64748b;
    font-size: 0.78rem;
}

.chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 7px;
}

.chip {
    border-radius: 999px;
    background: #e2e8f0;
    color: #334155;
    padding: 3px 8px;
    font-size: 0.72rem;
    font-weight: 800;
}

.chip.open,
.chip.unread {
    background: #dcfce7;
    color: #166534;
}

.chip.closed {
    background: #fee2e2;
    color: #991b1b;
}

.chip.scheduled,
.chip.running {
    background: #eaf2ff;
    color: #1d5fbf;
}

.chip.completed {
    background: #dcfce7;
    color: #166534;
}

.chip.completed_with_errors,
.chip.canceled {
    background: #fee2e2;
    color: #991b1b;
}

.chat-header {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: center;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 14px;
}

.chat-header h2,
.section-toolbar h2 {
    color: #0f172a;
    font-size: 1.35rem;
    font-weight: 900;
}

.chat-header p {
    color: #64748b;
}

.message-list {
    min-height: 360px;
    max-height: 460px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px 0;
}

.message-bubble {
    max-width: 74%;
    border-radius: 8px;
    padding: 10px 12px;
    border: 1px solid #dbe3eb;
    background: #f8fafc;
    align-self: flex-start;
}

.message-bubble.outbound {
    align-self: flex-end;
    background: #dcfce7;
    border-color: #bbf7d0;
}

.message-bubble p {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.message-meta {
    display: flex;
    gap: 10px;
    justify-content: flex-end;
    margin-top: 6px;
}

.failed {
    color: #dc2626;
}

.quick-replies {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 10px;
}

.quick-replies button,
.text-btn {
    border: none;
    background: #eff6ff;
    color: #1d4ed8;
    border-radius: 8px;
    padding: 8px 10px;
    font-weight: 800;
    cursor: pointer;
}

.composer {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 130px;
    align-items: stretch;
}

.template-send {
    display: grid;
    grid-template-columns: 180px 90px minmax(0, 1fr) 140px;
    gap: 10px;
    border-top: 1px solid #e2e8f0;
    margin-top: 14px;
    padding-top: 14px;
}

.profile-facts {
    margin: 6px 0 16px;
}

.notes-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 10px;
}

.notes-list article {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 10px;
    background: #f8fafc;
}

.section-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
}

.section-toolbar.tight {
    margin-bottom: 10px;
}

.contact-editor {
    display: grid;
    grid-template-columns: repeat(6, minmax(120px, 1fr));
    gap: 10px;
    margin-bottom: 16px;
}

.table-wrap {
    overflow: auto;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
}

table {
    width: 100%;
    border-collapse: collapse;
    min-width: 1000px;
}

th,
td {
    border-bottom: 1px solid #e2e8f0;
    padding: 10px;
    text-align: left;
    font-size: 0.88rem;
}

th {
    background: #f8fafc;
    color: #475569;
    font-size: 0.76rem;
    text-transform: uppercase;
}

td input,
th input {
    width: 16px;
    height: 16px;
}

.templates-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    gap: 18px;
}

.campaigns-grid {
    display: grid;
    grid-template-columns: minmax(0, 0.95fr) minmax(360px, 1.05fr);
    gap: 18px;
}

.campaign-builder,
.campaign-history,
.usage-panel {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.field-block {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.field-block > span,
.campaign-pick-header > span,
.compact-field span,
.usage-row span,
.campaign-stats span {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 800;
    text-transform: uppercase;
}

.campaign-pick-header {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: center;
}

.campaign-contact-list {
    max-height: 310px;
    overflow-y: auto;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
}

.campaign-contact-row {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    padding: 10px;
    border-bottom: 1px solid #e2e8f0;
}

.campaign-contact-row:last-child {
    border-bottom: none;
}

.campaign-contact-row input {
    width: 18px;
    height: 18px;
}

.campaign-contact-row strong,
.campaign-contact-row small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.campaign-contact-row strong {
    color: #0f172a;
}

.campaign-contact-row small {
    color: #64748b;
    margin-top: 2px;
}

.campaign-summary,
.limits-grid,
.usage-columns {
    display: grid;
    gap: 12px;
}

.campaign-summary {
    grid-template-columns: repeat(4, minmax(0, 1fr));
}

.campaign-summary article {
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #f8fafc;
    padding: 12px;
}

.campaign-summary span {
    color: #64748b;
    font-size: 0.76rem;
    font-weight: 800;
    text-transform: uppercase;
}

.campaign-summary strong {
    display: block;
    margin-top: 4px;
    color: #0f172a;
    font-size: 1.35rem;
}

.campaign-row {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #ffffff;
    padding: 14px;
}

.campaign-row-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
}

.campaign-row h3,
.campaign-row p {
    margin: 0;
}

.campaign-row p {
    color: #64748b;
    margin-top: 4px;
}

.campaign-progress {
    height: 9px;
    overflow: hidden;
    border-radius: 8px;
    background: #e2e8f0;
    margin: 12px 0;
}

.campaign-progress span {
    display: block;
    height: 100%;
    background: #12804f;
}

.campaign-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 12px;
}

.campaign-stats p {
    border: 1px solid #eef2f7;
    border-radius: 8px;
    background: #f8fafc;
    padding: 8px;
}

.campaign-stats strong {
    display: block;
    color: #0f172a;
    margin-top: 2px;
}

.campaign-recipients {
    margin-top: 12px;
    border-top: 1px solid #e2e8f0;
    padding-top: 10px;
}

.campaign-recipients summary {
    cursor: pointer;
    color: #334155;
    font-weight: 800;
}

.campaign-recipient-row {
    display: grid;
    grid-template-columns: minmax(120px, 1fr) 82px 120px;
    gap: 8px;
    align-items: start;
    padding: 8px 0;
    border-bottom: 1px solid #eef2f7;
}

.campaign-recipient-row span,
.campaign-recipient-row em {
    overflow-wrap: anywhere;
}

.campaign-recipient-row strong,
.campaign-recipient-row small,
.campaign-recipient-row em {
    color: #64748b;
    font-size: 0.78rem;
}

.campaign-recipient-row em {
    grid-column: 1 / -1;
    font-style: normal;
    color: #be123c;
}

.campaign-recipient-row em.delivery-waiting {
    color: #475569;
}

.template-row,
.automation-row {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 14px;
    background: #ffffff;
    margin-bottom: 10px;
}

.template-row {
    display: flex;
    justify-content: space-between;
    gap: 14px;
}

.template-row p {
    color: #475569;
    margin-top: 4px;
}

.template-meta {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: #475569;
    font-size: 0.82rem;
    font-weight: 800;
    min-width: 110px;
    text-align: right;
}

.automation-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
}

.automation-row {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.automation-options {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
}

.analytics-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 14px;
}

.limits-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin-top: 14px;
}

.usage-columns {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin-top: 18px;
}

.usage-panel {
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #ffffff;
    padding: 14px;
}

.usage-errors {
    margin-top: 18px;
}

.usage-panel h3,
.usage-panel p {
    margin: 0;
}

.usage-panel h3 {
    color: #0f172a;
    font-size: 1rem;
    font-weight: 900;
}

.usage-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    border-top: 1px solid #eef2f7;
    padding-top: 10px;
}

.usage-row span,
.usage-row strong {
    min-width: 0;
}

.usage-row strong {
    color: #0f172a;
    max-width: 58%;
    text-align: right;
    overflow-wrap: anywhere;
}

.compact-field {
    width: 120px;
}

.compact-field input {
    min-height: 40px;
}

.analytics-card {
    border: 1px solid #dbeafe;
    border-radius: 8px;
    background: #f8fbff;
    padding: 18px;
}

.analytics-card span {
    color: #475569;
    font-size: 0.82rem;
    font-weight: 800;
}

.analytics-card strong {
    display: block;
    margin-top: 8px;
    color: #0f172a;
    font-size: 2rem;
    font-weight: 900;
}

.empty-state {
    border: 1px dashed #cbd5e1;
    border-radius: 8px;
    color: #64748b;
    background: #f8fafc;
    padding: 18px;
    text-align: center;
    font-weight: 700;
}

.empty-state.tall {
    min-height: 280px;
    display: flex;
    align-items: center;
    justify-content: center;
}

.empty-state.compact {
    padding: 10px;
    font-size: 0.85rem;
}

.hidden {
    display: none;
}

@media (max-width: 1200px) {
    .setup-grid,
    .inbox-layout,
    .templates-grid,
    .campaigns-grid,
    .usage-columns,
    .limits-grid {
        grid-template-columns: 1fr;
    }

    .conversation-panel,
    .chat-panel,
    .profile-panel {
        min-height: auto;
    }
}

@media (max-width: 760px) {
    .crm-page {
        width: min(100vw - 20px, 100%);
        padding-top: 60px;
    }

    .crm-header,
    .section-toolbar,
    .chat-header,
    .template-row {
        flex-direction: column;
        align-items: stretch;
    }

    .status-box,
    .toolbar-actions,
    .action-row,
    .header-actions,
    .date-filters {
        width: 100%;
        flex-wrap: wrap;
    }

    .mode-switch,
    .form-grid,
    .contact-editor,
    .automation-list,
    .analytics-grid,
    .campaign-summary,
    .campaign-stats,
    .composer,
    .template-send,
    .automation-options {
        grid-template-columns: 1fr;
    }

    .span-2 {
        grid-column: span 1;
    }

    .message-bubble {
        max-width: 92%;
    }
}

.crm-page {
    width: min(1560px, calc(100vw - 32px));
    padding: 28px 0 64px;
    color: #172033;
}

.crm-header,
.panel,
.conversation-panel,
.chat-panel,
.profile-panel,
.inbox-command-bar,
.quick-chat-card {
    background: #ffffff;
    border: 1px solid #d8e0ea;
    box-shadow: 0 18px 46px rgba(25, 37, 55, 0.1);
}

.crm-header {
    position: relative;
    overflow: hidden;
    padding: 26px 28px;
}

.crm-header::before {
    content: "";
    position: absolute;
    inset: 0 auto 0 0;
    width: 6px;
    background: #19a463;
}

.header-copy,
.header-status {
    position: relative;
    z-index: 1;
}

.header-copy {
    max-width: 720px;
}

.eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: #0f8b52;
    margin: 0 0 8px;
}

.crm-header h1 {
    margin: 0 0 8px;
    color: #101827;
    font-size: 2rem;
    line-height: 1.08;
}

.subtitle {
    margin: 0;
    color: #5d6b82;
}

.header-status {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
    flex-wrap: wrap;
}

.live-pill,
.sync-status {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    border-radius: 8px;
    border: 1px solid #cbd6e2;
    background: #f8fafc;
    color: #314158;
    min-height: 40px;
    padding: 0 12px;
    font-weight: 850;
    font-size: 0.86rem;
}

.live-pill .app-icon {
    color: #167f4f;
}

.live-pill.syncing .app-icon,
.sync-status.busy .app-icon {
    animation: pulseDot 1s linear infinite;
}

.status-box {
    min-width: 240px;
    background: #f7fbf9;
    border-color: #cfe6d9;
}

.status-label,
.status-detail {
    margin: 0;
}

.status-dot {
    box-shadow: 0 0 0 5px rgba(148, 163, 184, 0.14);
}

.status-dot.ok {
    box-shadow: 0 0 0 5px rgba(22, 163, 74, 0.14);
}

.status-dot.error {
    box-shadow: 0 0 0 5px rgba(220, 38, 38, 0.14);
}

.notice {
    box-shadow: 0 12px 28px rgba(25, 37, 55, 0.08);
}

.live-toast {
    position: fixed;
    right: 24px;
    bottom: 24px;
    z-index: 200;
    width: min(390px, calc(100vw - 32px));
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr);
    gap: 12px;
    align-items: center;
    border: 1px solid #b7ddc8;
    border-radius: 8px;
    background: #ffffff;
    color: #102018;
    padding: 12px;
    text-align: left;
    box-shadow: 0 20px 54px rgba(16, 32, 24, 0.18);
    cursor: pointer;
}

.live-toast strong,
.live-toast small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.live-toast strong {
    font-size: 0.95rem;
}

.live-toast small {
    color: #5d6b82;
    margin-top: 2px;
}

.toast-icon {
    width: 42px;
    height: 42px;
    border-radius: 8px;
    background: #e9f8ef;
    color: #0f8b52;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.tabs {
    margin: 18px 0 14px;
    padding: 6px;
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.76);
}

.tabs button {
    flex: 1 1 150px;
    justify-content: center;
    border-color: transparent;
    background: transparent;
    color: #42526a;
}

.tabs button:hover {
    background: #eef6f2;
    color: #0f6f46;
}

.tabs button.active {
    background: #12372a;
    border-color: #12372a;
}

.summary-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 18px;
}

.summary-card {
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #ffffff;
    padding: 14px;
    box-shadow: 0 10px 24px rgba(25, 37, 55, 0.06);
}

.summary-card > span {
    width: 42px;
    height: 42px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.summary-card p,
.summary-card strong {
    margin: 0;
}

.summary-card p {
    color: #65748a;
    font-size: 0.78rem;
    font-weight: 850;
    text-transform: uppercase;
}

.summary-card strong {
    color: #101827;
    font-size: 1.45rem;
    line-height: 1.1;
}

.summary-card.green > span {
    background: #e9f8ef;
    color: #0f8b52;
}

.summary-card.amber > span {
    background: #fff4d7;
    color: #a46300;
}

.summary-card.blue > span {
    background: #eaf2ff;
    color: #1d5fbf;
}

.summary-card.ink > span {
    background: #edf0f5;
    color: #263346;
}

.panel {
    padding: 24px;
}

.setup-grid,
.templates-grid {
    gap: 18px;
}

.setup-side,
.template-form,
.test-message-box,
.profile-panel,
.composer,
.template-send {
    gap: 12px;
}

input,
select,
textarea {
    min-height: 42px;
    border-color: #cfd8e3;
    color: #102033;
    transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}

textarea {
    line-height: 1.45;
}

input:hover,
select:hover,
textarea:hover {
    border-color: #9fb0c4;
}

.primary-btn,
.secondary-btn,
.danger-btn,
.quick-replies button,
.text-btn {
    transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease, border-color 0.15s ease;
}

.primary-btn {
    background: #12804f;
    box-shadow: 0 10px 20px rgba(18, 128, 79, 0.18);
}

.primary-btn:hover:not(:disabled),
.secondary-btn:hover:not(:disabled),
.danger-btn:hover:not(:disabled),
.quick-replies button:hover:not(:disabled),
.text-btn:hover {
    transform: translateY(-1px);
}

.secondary-btn {
    border: 1px solid #d8e0ea;
    background: #f4f7fa;
    color: #253247;
}

.danger-btn {
    border: 1px solid #be123c;
    background: #be123c;
    color: #ffffff;
    box-shadow: 0 10px 20px rgba(190, 18, 60, 0.14);
}

.action-btn,
.icon-text-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
}

.row-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.danger-text {
    background: #fff1f2;
    color: #be123c;
}

.icon-btn {
    width: 42px;
    min-width: 42px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.inbox-layout {
    display: grid;
    grid-template-columns: minmax(300px, 360px) minmax(480px, 1fr) minmax(290px, 330px);
    grid-auto-rows: auto 1fr;
    gap: 16px;
    align-items: stretch;
}

.inbox-command-bar {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    border-radius: 8px;
    padding: 16px 18px;
}

.new-chat-toggle {
    min-width: 124px;
}

.new-chat-toggle.active {
    background: #263346;
    box-shadow: 0 10px 20px rgba(38, 51, 70, 0.16);
}

.quick-chat-card {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: minmax(170px, 0.55fr) minmax(0, 1fr) auto;
    gap: 16px;
    align-items: end;
    border-radius: 8px;
    padding: 16px;
}

.quick-chat-fields {
    display: grid;
    grid-template-columns: minmax(160px, 1fr) minmax(150px, 0.9fr) minmax(132px, 0.72fr) minmax(220px, 1.2fr);
    gap: 10px;
    align-items: end;
}

.quick-chat-fields label {
    min-width: 0;
}

.quick-chat-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    align-items: flex-end;
}

.quick-chat-title {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    color: #0f7047;
    font-weight: 900;
    min-height: 48px;
}

.quick-chat-title strong {
    display: block;
    color: #101827;
}

.quick-chat-title span {
    display: block;
    color: #6d7b90;
    font-size: 0.78rem;
    font-weight: 800;
    margin-top: 2px;
}

.inbox-command-bar h2,
.inbox-command-bar p,
.panel-heading h3,
.panel-heading p {
    margin: 0;
}

.inbox-command-bar h2 {
    color: #101827;
    font-size: 1.18rem;
    font-weight: 900;
}

.inbox-command-bar p,
.panel-heading p {
    color: #65748a;
    font-size: 0.86rem;
}

.sync-status .app-icon {
    color: #94a3b8;
    font-size: 0.58rem;
    fill: currentColor;
    stroke-width: 0;
}

.sync-status.active .app-icon {
    color: #16a34a;
}

.conversation-panel,
.chat-panel,
.profile-panel {
    min-height: 720px;
    max-height: calc(100vh - 245px);
    overflow: hidden;
}

.conversation-panel,
.profile-panel {
    display: flex;
    flex-direction: column;
}

.conversation-panel {
    padding: 14px;
}

.panel-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 12px;
    margin-bottom: 12px;
    border-bottom: 1px solid #e7ecf2;
}

.panel-heading.compact {
    margin-bottom: 4px;
}

.panel-heading h3 {
    color: #101827;
    font-size: 1rem;
    font-weight: 900;
}

.unread-counter {
    min-width: 30px;
    height: 30px;
    border-radius: 8px;
    background: #12804f;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 900;
}

.filter-stack {
    gap: 9px;
    margin-bottom: 12px;
}

.filter-row {
    align-items: stretch;
}

.filter-row input,
.filter-row select {
    min-width: 0;
}

.contact-filters {
    display: grid;
    grid-template-columns: minmax(180px, 1fr) 150px 150px minmax(120px, 0.7fr) 110px;
    gap: 10px;
    margin: 0 0 16px;
}

.conversation-panel > .empty-state,
.conversation-panel > .conversation-item {
    flex: 0 0 auto;
}

.conversation-panel {
    overflow-y: auto;
}

.conversation-item {
    grid-template-columns: 46px minmax(0, 1fr);
    gap: 12px;
    padding: 12px;
    border-color: #e4e9f0;
    background: #ffffff;
}

.conversation-item:hover {
    border-color: #b7ddc8;
    background: #fbfefd;
}

.conversation-item.active {
    border-color: #12804f;
    background: #eef9f3;
    box-shadow: inset 4px 0 0 #12804f;
}

.conversation-item.unread:not(.active) {
    border-color: #b7ddc8;
    box-shadow: inset 4px 0 0 #19a463;
}

.avatar {
    width: 46px;
    height: 46px;
    background: #e8f5ef;
    color: #0f7047;
    border: 1px solid #cae7d8;
}

.avatar.large {
    width: 52px;
    height: 52px;
    flex: 0 0 52px;
}

.conversation-copy p {
    margin: 4px 0 0;
    color: #5d6b82;
    font-size: 0.9rem;
}

.conversation-top strong {
    color: #101827;
}

.chip {
    border-radius: 8px;
    background: #edf1f6;
    color: #44546a;
}

.chip.open {
    background: #e9f8ef;
    color: #0f7047;
}

.chip.unread {
    background: #12804f;
    color: #ffffff;
}

.chip.closed {
    background: #feecef;
    color: #a31d2e;
}

.chat-panel {
    display: flex;
    flex-direction: column;
    padding: 0;
}

.chat-header {
    padding: 16px 18px;
    border-bottom-color: #e7ecf2;
}

.chat-title {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 12px;
}

.chat-title h2 {
    margin: 0;
    font-size: 1.25rem;
}

.chat-title p {
    margin: 3px 0 0;
}

.header-actions {
    flex-wrap: wrap;
    justify-content: flex-end;
}

.window-warning {
    margin: 12px 18px 0;
}

.composer-warning {
    margin: 12px 18px 0;
    border: 1px solid #fecaca;
    background: #fff1f2;
    color: #9f1239;
    padding: 12px 14px;
    border-radius: 8px;
    font-weight: 800;
}

.message-list {
    flex: 1 1 auto;
    min-height: 420px;
    max-height: none;
    padding: 18px;
    background: #f5f8fb;
    overflow-y: auto;
}

.message-bubble {
    max-width: min(74%, 620px);
    border-radius: 8px;
    background: #ffffff;
    border-color: #dde5ef;
    box-shadow: 0 8px 18px rgba(25, 37, 55, 0.06);
}

.message-bubble.outbound {
    background: #ddf7e8;
    border-color: #bce8cf;
}

.message-bubble p {
    margin: 0;
    color: #142033;
}

.message-meta {
    color: #6d7b90;
}

.message-media {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 7px;
}

.message-media img {
    width: min(320px, 100%);
    max-height: 280px;
    border-radius: 8px;
    object-fit: contain;
    background: #eef2f7;
    border: 1px solid #d8e0ea;
}

.message-media small {
    color: #6d7b90;
    font-size: 0.76rem;
    overflow-wrap: anywhere;
}

.media-download,
.media-unavailable {
    min-height: 58px;
    border-radius: 8px;
    border: 1px solid #d8e0ea;
    background: #f8fafc;
    color: #1e293b;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px;
    text-decoration: none;
}

.media-download .app-icon,
.media-unavailable .app-icon {
    color: #12804f;
    font-size: 1.15rem;
}

.media-unavailable {
    color: #64748b;
}

.quick-replies {
    padding: 12px 18px 0;
    margin-bottom: 0;
}

.quick-replies button {
    background: #eef5ff;
    color: #1d5fbf;
    border: 1px solid #cfe0fb;
}

.composer {
    grid-template-columns: minmax(0, 1fr) 142px;
    gap: 10px;
    padding: 12px 18px 0;
    align-items: stretch;
}

.composer-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
}

.composer-shell textarea {
    padding-right: 96px;
}

.composer-tools {
    position: absolute;
    top: 6px;
    right: 6px;
    display: flex;
    gap: 6px;
}

.composer-tools .icon-btn {
    width: 34px;
    min-width: 34px;
    min-height: 34px;
    background: #ffffff;
}

.composer-tools .icon-btn.active {
    border-color: #12804f;
    color: #12804f;
    background: #eef9f3;
}

.attached-media {
    min-height: 52px;
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #f8fafc;
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 34px;
    align-items: center;
    gap: 9px;
    padding: 6px 8px;
}

.attached-media img,
.attached-media > .app-icon {
    width: 44px;
    height: 40px;
    border-radius: 8px;
    object-fit: cover;
    background: #eef2f7;
}

.attached-media > .app-icon {
    color: #12804f;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

.attached-media span {
    color: #334155;
    font-size: 0.86rem;
    font-weight: 800;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.emoji-panel {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    width: 244px;
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 6px;
    padding: 10px;
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 18px 36px rgba(25, 37, 55, 0.18);
    z-index: 4;
}

.emoji-panel button {
    width: 32px;
    height: 32px;
    min-height: 32px;
    border: none;
    border-radius: 8px;
    background: #f4f7fa;
    padding: 0;
    font-size: 1.1rem;
}

.icon-btn.flat {
    width: 30px;
    min-width: 30px;
    min-height: 30px;
    border: none;
    background: transparent;
    color: #64748b;
    box-shadow: none;
}

.composer button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
}

.template-send {
    grid-template-columns: 180px 100px minmax(0, 1fr) 142px;
    margin: 12px 18px 18px;
    padding-top: 12px;
}

.profile-panel {
    padding: 16px;
    overflow-y: auto;
}

.profile-facts p,
.status-list p {
    margin: 0;
}

.notes-list article {
    background: #fbfcfe;
}

.table-wrap {
    background: #ffffff;
}

tbody tr:hover {
    background: #f8fafc;
}

.analytics-card {
    background: #ffffff;
    border-color: #d8e0ea;
    box-shadow: 0 10px 24px rgba(25, 37, 55, 0.05);
}

.analytics-card strong {
    font-size: 1.75rem;
}

@keyframes pulseDot {
    0%,
    100% {
        opacity: 0.45;
    }

    50% {
        opacity: 1;
    }
}

@keyframes iconSpin {
    to {
        transform: rotate(360deg);
    }
}

@media (max-width: 1280px) {
    .summary-strip {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .inbox-layout {
        grid-template-columns: minmax(320px, 0.42fr) minmax(0, 1fr);
    }

    .quick-chat-card {
        grid-template-columns: minmax(160px, 0.4fr) minmax(0, 1fr);
    }

    .quick-chat-actions {
        grid-column: 1 / -1;
        justify-content: flex-end;
    }

    .profile-panel {
        grid-column: 1 / -1;
        min-height: auto;
        max-height: none;
    }
}

@media (max-width: 920px) {
    .inbox-layout,
    .setup-grid,
    .templates-grid,
    .campaigns-grid,
    .usage-columns,
    .limits-grid {
        grid-template-columns: 1fr;
    }

    .quick-chat-card,
    .contact-filters {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .quick-chat-fields {
        grid-column: 1 / -1;
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .quick-chat-title {
        grid-column: 1 / -1;
    }

    .conversation-panel,
    .chat-panel,
    .profile-panel {
        max-height: none;
        min-height: auto;
    }

    .message-list {
        min-height: 360px;
    }
}

@media (max-width: 760px) {
    .crm-page {
        width: min(100vw - 20px, 100%);
        padding-top: 58px;
    }

    .crm-header,
    .inbox-command-bar {
        flex-direction: column;
        align-items: stretch;
    }

    .header-status,
    .toolbar-actions {
        justify-content: stretch;
    }

    .live-pill,
    .sync-status,
    .status-box {
        width: 100%;
    }

    .summary-strip {
        grid-template-columns: 1fr;
    }

    .campaign-summary,
    .campaign-stats {
        grid-template-columns: 1fr;
    }

    .campaign-pick-header,
    .campaign-row-top {
        flex-direction: column;
        align-items: stretch;
    }

    .campaign-recipient-row {
        grid-template-columns: 1fr;
    }

    .chat-header,
    .chat-title {
        align-items: flex-start;
    }

    .template-send,
    .composer,
    .quick-chat-card,
    .quick-chat-fields,
    .contact-filters {
        grid-template-columns: 1fr;
    }

    .quick-chat-title {
        grid-column: auto;
    }

    .quick-chat-actions {
        flex-direction: column-reverse;
        align-items: stretch;
    }

    .new-chat-toggle {
        width: 100%;
    }

    .message-bubble {
        max-width: 92%;
    }

    .live-toast {
        right: 12px;
        bottom: 12px;
    }
}

.inbox-layout {
    grid-template-columns: minmax(320px, 390px) minmax(0, 1fr);
    grid-auto-rows: auto;
}

.quick-chat-card {
    grid-template-columns: 1fr;
    align-items: stretch;
    gap: 14px;
    padding: 18px;
}

.quick-chat-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid #e7ecf2;
}

.quick-chat-mode {
    min-height: 34px;
    display: inline-flex;
    align-items: center;
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #f4f7fa;
    color: #44546a;
    padding: 0 10px;
    font-size: 0.78rem;
    font-weight: 850;
    white-space: nowrap;
}

.quick-chat-mode.connected {
    border-color: #b7ddc8;
    background: #e9f8ef;
    color: #0f7047;
}

.quick-chat-fields {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: start;
}

.quick-chat-message textarea {
    min-height: 88px;
}

.quick-chat-template {
    display: grid;
    grid-template-columns: minmax(190px, 1fr) minmax(190px, 1fr) 100px minmax(180px, 1fr) 150px;
    gap: 10px;
    align-items: end;
    border-top: 1px solid #e7ecf2;
    padding-top: 12px;
}

.quick-chat-template-copy {
    min-width: 0;
}

.quick-chat-template-copy strong,
.quick-chat-template-copy span {
    display: block;
}

.quick-chat-template-copy strong {
    color: #101827;
    font-size: 0.9rem;
}

.quick-chat-template-copy span {
    color: #65748a;
    font-size: 0.78rem;
    font-weight: 750;
    line-height: 1.35;
    margin-top: 2px;
}

.quick-chat-actions {
    border-top: 1px solid #e7ecf2;
    padding-top: 12px;
}

.filter-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.filter-actions .secondary-btn {
    min-height: 38px;
    box-shadow: none;
}

.filter-actions .secondary-btn.active {
    background: #12372a;
    border-color: #12372a;
    color: #ffffff;
}

.conversation-panel,
.chat-panel {
    min-height: 720px;
    max-height: calc(100vh - 245px);
}

.chat-panel {
    overflow: hidden;
}

.triage-strip {
    padding: 12px 18px;
    border-bottom: 1px solid #e7ecf2;
    background: #fbfcfe;
}

.triage-chips {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
}

.triage-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin-top: 10px;
}

.triage-grid input,
.triage-grid select {
    min-height: 38px;
    padding: 8px 10px;
    font-size: 0.88rem;
}

.message-list {
    min-height: 300px;
}

.team-notes {
    border-top: 1px solid #e7ecf2;
    padding: 12px 18px 16px;
    background: #ffffff;
}

.notes-composer {
    display: grid;
    grid-template-columns: 150px minmax(0, 1fr) 110px;
    gap: 10px;
    align-items: end;
}

.notes-composer h3,
.notes-composer p {
    margin: 0;
}

.notes-composer h3 {
    color: #101827;
    font-size: 0.98rem;
    font-weight: 900;
}

.notes-composer p {
    color: #65748a;
    font-size: 0.82rem;
    margin-top: 2px;
}

.notes-composer textarea {
    min-height: 54px;
}

.notes-list {
    max-height: 126px;
    overflow-y: auto;
}

@media (max-width: 1280px) {
    .quick-chat-template {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .quick-chat-template-copy,
    .quick-chat-template .action-btn {
        grid-column: 1 / -1;
    }

    .quick-chat-fields,
    .triage-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 920px) {
    .inbox-layout {
        grid-template-columns: 1fr;
    }

    .conversation-panel,
    .chat-panel {
        max-height: none;
        min-height: auto;
    }

    .notes-composer {
        grid-template-columns: 1fr;
    }
}

@media (max-width: 760px) {
    .quick-chat-header {
        flex-direction: column;
        align-items: stretch;
    }

    .quick-chat-mode {
        justify-content: center;
        white-space: normal;
        text-align: center;
    }

    .quick-chat-fields,
    .quick-chat-template,
    .triage-grid {
        grid-template-columns: 1fr;
    }

    .quick-chat-fields .span-2 {
        grid-column: span 1;
    }

    .triage-strip,
    .team-notes {
        padding-left: 14px;
        padding-right: 14px;
    }
}

.inbox-layout {
    align-items: start;
}

.conversation-panel,
.chat-panel {
    height: clamp(640px, calc(100vh - 220px), 860px);
    min-height: 0;
    max-height: none;
}

.chat-panel {
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.chat-header,
.triage-strip,
.quick-replies,
.composer,
.template-send,
.team-notes {
    flex: 0 0 auto;
}

.message-list {
    flex: 1 1 auto;
    min-height: 0;
    max-height: none;
    padding: 18px 18px 16px;
    background: #f3f7f9;
    overflow-y: auto;
    scroll-padding-bottom: 16px;
}

.message-bubble {
    max-width: min(70%, 620px);
    line-height: 1.45;
}

.message-bubble.outbound {
    background: #def8e9;
    border-color: #aee8c5;
}

.message-bubble p {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.message-meta {
    align-items: center;
    font-size: 0.76rem;
}

.message-media img {
    width: min(360px, 100%);
    max-height: 240px;
}

.quick-replies {
    display: flex;
    flex-wrap: nowrap;
    gap: 8px;
    overflow-x: auto;
    padding: 10px 18px;
    margin: 0;
    border-top: 1px solid #e7ecf2;
    background: #ffffff;
}

.quick-replies button {
    flex: 0 0 auto;
    min-height: 36px;
    max-width: 360px;
    padding: 0 12px;
    font-size: 0.88rem;
    line-height: 1.15;
    white-space: nowrap;
}

.composer {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 132px;
    gap: 10px;
    align-items: end;
    padding: 0 18px 12px;
    background: #ffffff;
}

.composer-shell textarea {
    min-height: 58px;
    max-height: 130px;
    padding-right: 96px;
    resize: vertical;
}

.composer-tools {
    top: 7px;
}

.composer > .primary-btn {
    min-height: 58px;
    padding: 0 16px;
    white-space: nowrap;
}

.template-send {
    display: grid;
    grid-template-columns: minmax(150px, 0.9fr) 92px minmax(0, 1fr) 128px;
    gap: 8px;
    margin: 0 18px 12px;
    padding-top: 10px;
    background: #ffffff;
}

.template-send select,
.template-send input,
.template-send button {
    min-height: 38px;
    font-size: 0.88rem;
}

.team-notes {
    padding: 10px 18px 14px;
}

.notes-composer {
    grid-template-columns: 130px minmax(0, 1fr) 102px;
}

.notes-composer textarea {
    min-height: 44px;
}

.notes-list {
    max-height: 92px;
}

@media (max-width: 920px) {
    .conversation-panel,
    .chat-panel {
        height: auto;
        min-height: auto;
    }

    .message-list {
        min-height: 360px;
    }
}

@media (max-width: 760px) {
    .composer,
    .template-send,
    .notes-composer {
        grid-template-columns: 1fr;
    }

    .composer > .primary-btn {
        min-height: 48px;
    }

    .quick-replies {
        flex-wrap: wrap;
    }

    .quick-replies button {
        max-width: 100%;
        white-space: normal;
    }
}

/* Final CRM visual refresh: keep these overrides after earlier duplicated rules. */
.crm-page {
    width: min(1660px, calc(100vw - 28px));
    padding: 24px 0 48px;
    color: #172033;
}

.crm-header,
.panel,
.conversation-panel,
.chat-panel,
.profile-panel,
.inbox-command-bar,
.quick-chat-card {
    border: 1px solid #dbe3ec;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 16px 36px rgba(22, 34, 51, 0.08);
}

.crm-header {
    padding: 22px 24px;
    background: linear-gradient(180deg, #ffffff 0%, #f8fbfa 100%);
}

.crm-header h1 {
    font-size: 1.95rem;
}

.subtitle {
    color: #5c6a7f;
    line-height: 1.45;
}

.tabs {
    gap: 6px;
    margin: 14px 0 12px;
    background: #f8fafc;
    box-shadow: inset 0 0 0 1px rgba(219, 227, 236, 0.72);
}

.tabs button {
    min-height: 40px;
}

.summary-strip {
    gap: 10px;
    margin-bottom: 14px;
}

.summary-card {
    min-height: 68px;
    padding: 12px 14px;
}

.summary-card strong {
    font-size: 1.34rem;
}

.inbox-command-bar {
    padding: 14px 16px;
    background: #ffffff;
}

.inbox-layout {
    grid-template-columns: minmax(300px, 370px) minmax(0, 1fr);
    gap: 14px;
    align-items: start;
}

.conversation-panel,
.chat-panel {
    position: sticky;
    top: 12px;
    height: clamp(600px, calc(100vh - 28px), 920px);
    min-height: 0;
    max-height: none;
}

.conversation-panel {
    padding: 12px;
    overflow-y: auto;
    scrollbar-gutter: stable;
}

.panel-heading {
    padding-bottom: 10px;
    margin-bottom: 10px;
}

.filter-stack {
    gap: 8px;
    margin-bottom: 10px;
    padding: 10px;
    border: 1px solid #edf1f5;
    border-radius: 8px;
    background: #f8fafc;
}

.filter-row {
    gap: 8px;
}

.conversation-item {
    grid-template-columns: 42px minmax(0, 1fr);
    gap: 10px;
    padding: 10px;
    margin-bottom: 8px;
    border-color: #e1e7ee;
    box-shadow: 0 2px 8px rgba(22, 34, 51, 0.04);
}

.conversation-item:hover {
    border-color: #9ed7b7;
    box-shadow: 0 8px 18px rgba(22, 34, 51, 0.08);
}

.conversation-item.active {
    background: #eef9f4;
    box-shadow: inset 4px 0 0 #12804f, 0 8px 18px rgba(18, 128, 79, 0.08);
}

.conversation-copy p {
    font-size: 0.84rem;
    line-height: 1.35;
}

.chat-panel {
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.chat-header {
    min-height: 72px;
    padding: 14px 16px;
    background: #ffffff;
    border-bottom: 1px solid #dfe6ee;
}

.chat-title h2 {
    font-size: 1.12rem;
    line-height: 1.2;
}

.chat-title p {
    color: #6a778b;
    font-size: 0.84rem;
    overflow-wrap: anywhere;
}

.header-actions {
    gap: 8px;
}

.triage-strip {
    padding: 10px 16px;
    background: #f8fafc;
}

.triage-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
}

.triage-grid label span {
    font-size: 0.7rem;
}

.triage-grid input,
.triage-grid select {
    min-height: 34px;
    padding: 7px 9px;
    font-size: 0.84rem;
}

.window-warning,
.composer-warning {
    margin: 10px 16px 0;
    padding: 9px 11px;
    font-size: 0.86rem;
}

.chat-panel > .empty-state.tall {
    flex: 1 1 auto;
    margin: 16px;
}

.message-list {
    flex: 1 1 auto;
    min-height: 420px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 22px 24px 18px;
    background: #eef4f1;
    background-image:
        linear-gradient(0deg, rgba(255, 255, 255, 0.62), rgba(255, 255, 255, 0.62)),
        linear-gradient(135deg, rgba(18, 128, 79, 0.06) 25%, transparent 25%),
        linear-gradient(315deg, rgba(29, 95, 191, 0.05) 25%, transparent 25%);
    background-size: auto, 28px 28px, 28px 28px;
    overflow-y: auto;
    scroll-padding-bottom: 18px;
}

.message-bubble {
    max-width: min(68%, 680px);
    padding: 10px 12px 8px;
    border: 1px solid #dfe6ee;
    background: #ffffff;
    color: #152033;
    box-shadow: 0 5px 14px rgba(22, 34, 51, 0.08);
}

.message-bubble.outbound {
    background: #ddf7e8;
    border-color: #b7e8cc;
}

.message-bubble p {
    margin: 0;
    line-height: 1.48;
}

.message-meta {
    margin-top: 6px;
    gap: 8px;
    flex-wrap: wrap;
    color: #6a778b;
    font-size: 0.72rem;
}

.message-media img {
    width: min(380px, 100%);
    max-height: 260px;
}

.quick-replies {
    flex: 0 0 auto;
    gap: 8px;
    padding: 8px 16px;
    border-top: 1px solid #dfe6ee;
    background: #ffffff;
}

.quick-replies button {
    min-height: 34px;
    max-width: 340px;
    padding: 0 11px;
    border-color: #cfe0fb;
    background: #f2f7ff;
    font-size: 0.84rem;
}

.composer {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 126px;
    gap: 10px;
    align-items: end;
    padding: 10px 16px;
    border-top: 1px solid #dfe6ee;
    background: #ffffff;
}

.composer-shell textarea {
    min-height: 52px;
    max-height: 120px;
    padding: 10px 88px 10px 12px;
    resize: vertical;
}

.composer-tools {
    top: 6px;
    right: 6px;
}

.composer-tools .icon-btn {
    width: 32px;
    min-width: 32px;
    min-height: 32px;
}

.composer > .primary-btn {
    min-height: 52px;
    padding: 0 14px;
    white-space: nowrap;
}

.template-send {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: minmax(150px, 0.9fr) 92px minmax(0, 1fr) 126px;
    gap: 8px;
    margin: 0;
    padding: 8px 16px 10px;
    border-top: 1px solid #edf1f5;
    background: #fbfcfe;
}

.template-send select,
.template-send input,
.template-send button {
    min-height: 36px;
    font-size: 0.84rem;
}

.team-notes {
    flex: 0 0 auto;
    padding: 8px 16px 10px;
    border-top: 1px solid #dfe6ee;
    background: #ffffff;
}

.notes-composer {
    grid-template-columns: 120px minmax(0, 1fr) 96px;
    gap: 8px;
}

.notes-composer h3 {
    font-size: 0.9rem;
}

.notes-composer p {
    font-size: 0.76rem;
}

.notes-composer textarea {
    min-height: 38px;
    max-height: 70px;
}

.notes-list {
    max-height: 72px;
    gap: 6px;
    margin-top: 8px;
}

.notes-list article {
    padding: 8px 10px;
}

.notes-list article p {
    margin: 0;
    line-height: 1.35;
}

.primary-btn {
    background: #107a4b;
}

.secondary-btn {
    background: #f4f7fa;
}

.primary-btn:focus-visible,
.secondary-btn:focus-visible,
.danger-btn:focus-visible,
.tabs button:focus-visible,
.conversation-item:focus-visible,
.quick-replies button:focus-visible {
    outline: 3px solid rgba(18, 128, 79, 0.22);
    outline-offset: 2px;
}

@media (max-width: 1280px) {
    .crm-page {
        width: min(100vw - 24px, 100%);
    }

    .summary-strip {
        grid-template-columns: repeat(4, minmax(0, 1fr));
    }

    .inbox-layout {
        grid-template-columns: minmax(280px, 340px) minmax(0, 1fr);
    }

    .quick-chat-fields,
    .triage-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 1040px) {
    .summary-strip {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .inbox-layout {
        grid-template-columns: 1fr;
    }

    .conversation-panel,
    .chat-panel {
        position: static;
        height: auto;
        min-height: auto;
    }

    .chat-panel {
        min-height: 720px;
    }
}

@media (max-width: 760px) {
    .crm-page {
        width: min(100vw - 18px, 100%);
        padding-top: 56px;
    }

    .crm-header,
    .inbox-command-bar,
    .quick-chat-header {
        flex-direction: column;
        align-items: stretch;
    }

    .summary-strip,
    .quick-chat-fields,
    .quick-chat-template,
    .triage-grid,
    .composer,
    .template-send,
    .notes-composer {
        grid-template-columns: 1fr;
    }

    .chat-panel {
        min-height: 680px;
    }

    .message-list {
        min-height: 380px;
        padding: 16px 14px;
    }

    .message-bubble {
        max-width: 92%;
    }

    .composer-shell textarea {
        padding-right: 88px;
    }
}

.professional-surface {
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #ffffff;
    padding: 18px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.04);
}

.campaign-hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(190px, 0.32fr);
    gap: 16px;
    align-items: stretch;
}

.eyebrow.inline {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    margin: 0 0 6px;
}

.campaign-hero h2,
.campaign-hero p,
.template-form-header h3,
.template-form-header p,
.launch-checklist h3,
.launch-checklist p,
.template-preview-panel p,
.campaign-schedule-facts p,
.campaign-row-facts p {
    margin: 0;
}

.campaign-hero h2 {
    color: #0f172a;
    font-size: 1.45rem;
    font-weight: 900;
}

.campaign-hero p,
.template-form-header p,
.template-preview-panel p {
    color: #64748b;
    margin-top: 5px;
    line-height: 1.45;
}

.readiness-card {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #f8fafc;
    padding: 14px;
}

.readiness-card.ready {
    border-color: #b7ddc8;
    background: #e9f8ef;
}

.readiness-card span,
.campaign-insights span,
.template-stats span,
.campaign-schedule-facts span,
.campaign-row-facts span,
.template-preview-panel > span,
.campaign-preview-panel > div > span {
    color: #64748b;
    font-size: 0.76rem;
    font-weight: 850;
    text-transform: uppercase;
}

.readiness-card strong,
.campaign-insights strong,
.template-stats strong {
    display: block;
    color: #0f172a;
    font-size: 1.45rem;
    line-height: 1.1;
    margin-top: 4px;
}

.readiness-card small {
    display: block;
    color: #4b5f77;
    font-weight: 750;
    margin-top: 6px;
}

.campaign-insights,
.template-stats,
.campaign-row-facts {
    display: grid;
    gap: 10px;
}

.campaign-insights {
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
}

.template-stats {
    grid-template-columns: repeat(4, minmax(0, 1fr));
}

.campaign-insights article,
.template-stats article,
.campaign-row-facts p {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #f8fafc;
    padding: 12px;
}

.campaign-insights article.success {
    border-color: #b7ddc8;
    background: #e9f8ef;
}

.campaign-insights article.warning {
    border-color: #fde68a;
    background: #fff7d6;
}

.campaign-insights article.danger {
    border-color: #fecdd3;
    background: #fff1f2;
}

.warning-list {
    display: grid;
    gap: 8px;
    border: 1px solid #fde68a;
    border-radius: 8px;
    background: #fffbeb;
    padding: 12px;
}

.warning-list.compact {
    padding: 10px;
}

.warning-list p {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr);
    gap: 8px;
    align-items: start;
    margin: 0;
    color: #854d0e;
    font-size: 0.86rem;
    font-weight: 750;
}

.warning-list .app-icon {
    margin-top: 1px;
}

.campaign-fields {
    grid-template-columns: repeat(4, minmax(0, 1fr));
}

.campaign-mode-toggle {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.campaign-mode-toggle button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 42px;
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #f8fafc;
    color: #314158;
    cursor: pointer;
    font: inherit;
    font-size: 0.86rem;
    font-weight: 850;
}

.campaign-mode-toggle button.active {
    border-color: #19a463;
    background: #e9f8ef;
    color: #0f7047;
}

.campaign-media-panel {
    display: grid;
    gap: 10px;
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #f8fafc;
    padding: 12px;
}

.template-image-picker {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #f8fafc;
    min-height: 48px;
    padding: 8px 10px;
}

.template-image-picker.compact {
    margin-top: 8px;
}

.template-image-picker strong,
.template-image-picker small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.template-image-picker strong {
    color: #102033;
    font-size: 0.86rem;
}

.template-image-picker small {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 750;
    margin-top: 2px;
}

.template-image-picker small.warning {
    color: #be123c;
}

.campaign-media-empty,
.campaign-media-row,
.campaign-preview-media span {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
}

.campaign-media-empty {
    grid-template-columns: 22px minmax(0, 1fr);
    min-height: 46px;
    color: #64748b;
    font-weight: 750;
}

.campaign-media-list,
.campaign-preview-media {
    display: grid;
    gap: 8px;
}

.campaign-media-row {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #ffffff;
    min-height: 48px;
    padding: 8px;
}

.campaign-media-row strong,
.campaign-media-row small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.campaign-media-row small {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 750;
    margin-top: 2px;
}

.campaign-media-row small.warning {
    color: #be123c;
}

.campaign-preview-media {
    margin-bottom: 8px;
}

.campaign-preview-media span {
    grid-template-columns: 18px minmax(0, 1fr);
    border: 1px solid rgba(15, 112, 71, 0.18);
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.56);
    color: #24513d;
    font-size: 0.82rem;
    font-weight: 800;
    padding: 7px 8px;
    overflow-wrap: anywhere;
}

.whatsapp-preview-bubble p {
    margin: 0;
}

.campaign-preview-panel,
.template-preview-panel {
    display: grid;
    gap: 12px;
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #f8fafc;
    padding: 14px;
}

.campaign-preview-panel {
    grid-template-columns: minmax(0, 1fr) minmax(210px, 0.35fr);
}

.whatsapp-preview-bubble {
    border: 1px solid #b7ddc8;
    border-radius: 8px;
    background: #e9f8ef;
    color: #102033;
    line-height: 1.5;
    margin-top: 8px;
    padding: 12px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.campaign-schedule-facts {
    display: grid;
    gap: 8px;
}

.campaign-schedule-facts p,
.campaign-row-facts p {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
}

.campaign-schedule-facts strong,
.campaign-row-facts strong {
    color: #0f172a;
    text-align: right;
}

.campaign-contact-row {
    grid-template-columns: 18px minmax(0, 1fr) minmax(145px, auto);
}

.recipient-meta,
.template-variables {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: flex-end;
}

.recipient-meta em,
.campaign-recipient-row strong {
    font-style: normal;
}

.campaign-submit {
    justify-content: center;
    width: 100%;
}

.launch-checklist {
    display: grid;
    gap: 8px;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #f8fafc;
    padding: 14px;
}

.launch-checklist h3 {
    color: #0f172a;
    font-size: 1rem;
    font-weight: 900;
}

.launch-checklist p {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr);
    gap: 8px;
    align-items: center;
    color: #64748b;
    font-weight: 750;
}

.launch-checklist p.done {
    color: #0f7047;
}

.campaign-row-facts {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin-bottom: 12px;
}

.template-library {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.template-row {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.template-row-header {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: flex-start;
}

.template-row-header p {
    margin: 6px 0 0;
    white-space: pre-wrap;
}

.template-variables {
    justify-content: flex-start;
}

.template-variables span {
    border: 1px solid #d8e0ea;
    border-radius: 8px;
    background: #f8fafc;
    color: #44546a;
    padding: 5px 8px;
    font-size: 0.78rem;
    font-weight: 800;
}

.template-actions {
    justify-content: flex-end;
    border-top: 1px solid #eef2f7;
    padding-top: 8px;
}

.template-form-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
}

.template-form-header h3 {
    color: #0f172a;
    font-size: 1.1rem;
    font-weight: 900;
}

.template-presets {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.template-presets .text-btn {
    min-height: 38px;
}

.template-form label {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.template-form label > span {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 850;
    text-transform: uppercase;
}

.template-form-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 10px;
}

.template-form-actions {
    display: grid;
    grid-template-columns: minmax(0, 0.7fr) minmax(0, 1fr);
    gap: 10px;
}

.chip.sent,
.chip.approved {
    background: #e9f8ef;
    color: #0f7047;
}

.chip.failed,
.chip.rejected,
.chip.skipped {
    background: #feecef;
    color: #a31d2e;
}

.chip.unknown,
.chip.draft,
.chip.sending {
    background: #fff7d6;
    color: #9a5b00;
}

/* Professional CRM workspace refresh. Keep this block last so it wins over older iterations above. */
.crm-shell {
    --crm-bg: #f4f7fb;
    --crm-surface: #ffffff;
    --crm-panel: #fbfcfe;
    --crm-border: #d9e2ec;
    --crm-border-soft: #e8edf3;
    --crm-text: #111827;
    --crm-muted: #64748b;
    --crm-muted-strong: #334155;
    --crm-green: #118056;
    --crm-green-dark: #0b5f41;
    --crm-blue: #2563eb;
    --crm-amber: #b7791f;
    --crm-red: #be123c;
    --crm-shadow: 0 18px 42px rgba(15, 23, 42, 0.08);
    width: 100%;
    min-height: 100vh;
    display: grid !important;
    grid-template-columns: 264px minmax(0, 1fr);
    align-items: stretch !important;
    justify-content: stretch !important;
    background:
        linear-gradient(180deg, rgba(255, 255, 255, 0.78), rgba(255, 255, 255, 0.2)),
        var(--crm-bg);
    color: var(--crm-text);
    font-family: "Inter", "Segoe UI", Arial, sans-serif;
}

.crm-shell,
.crm-shell * {
    box-sizing: border-box;
}

.crm-sidebar {
    position: sticky;
    top: 0;
    height: 100vh;
    min-height: 680px;
    display: flex;
    flex-direction: column;
    gap: 18px;
    padding: 18px 14px;
    background: #0f172a;
    color: #e2e8f0;
    border-right: 1px solid rgba(148, 163, 184, 0.26);
}

.sidebar-brand {
    min-height: 58px;
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr);
    align-items: center;
    gap: 11px;
    padding: 8px;
    border-radius: 8px;
    color: #ffffff;
    text-decoration: none;
}

.sidebar-brand:hover {
    background: rgba(255, 255, 255, 0.07);
}

.brand-mark {
    width: 42px;
    height: 42px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: #16a34a;
    color: #ffffff;
    box-shadow: 0 14px 28px rgba(22, 163, 74, 0.22);
}

.sidebar-brand strong,
.sidebar-brand small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sidebar-brand strong {
    font-size: 1rem;
    font-weight: 900;
}

.sidebar-brand small {
    margin-top: 2px;
    color: #94a3b8;
    font-size: 0.78rem;
    font-weight: 750;
}

.sidebar-nav {
    display: grid;
    gap: 5px;
}

.sidebar-nav button {
    width: 100%;
    min-height: 42px;
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    color: #cbd5e1;
    padding: 0 10px;
    text-align: left;
    font-size: 0.92rem;
    font-weight: 820;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.sidebar-nav button:hover {
    background: rgba(255, 255, 255, 0.07);
    color: #ffffff;
}

.sidebar-nav button.active {
    background: #ecfdf5;
    border-color: #bbf7d0;
    color: var(--crm-green-dark);
}

.sidebar-nav button span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sidebar-nav button em {
    min-width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: var(--crm-red);
    color: #ffffff;
    padding: 0 7px;
    font-size: 0.72rem;
    font-style: normal;
    font-weight: 900;
}

.sidebar-status {
    margin-top: auto;
    display: grid;
    grid-template-columns: 14px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    padding: 12px;
    border: 1px solid rgba(148, 163, 184, 0.24);
    border-radius: 8px;
    background: rgba(15, 23, 42, 0.7);
}

.sidebar-status strong,
.sidebar-status small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sidebar-status strong {
    color: #ffffff;
    font-size: 0.88rem;
    font-weight: 900;
}

.sidebar-status small {
    color: #94a3b8;
    font-size: 0.76rem;
    margin-top: 2px;
}

.crm-page {
    width: 100%;
    max-width: none;
    min-width: 0;
    min-height: 100vh;
    margin: 0;
    padding: 24px clamp(18px, 2vw, 34px) 44px;
    display: block;
    color: var(--crm-text);
}

.crm-header,
.panel,
.conversation-panel,
.chat-panel,
.profile-panel,
.inbox-command-bar,
.quick-chat-card,
.professional-surface,
.usage-panel {
    border: 1px solid var(--crm-border);
    border-radius: 8px;
    background: var(--crm-surface);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.crm-header {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 24px;
    overflow: hidden;
    padding: 24px 28px;
    background:
        linear-gradient(135deg, rgba(236, 253, 245, 0.9), rgba(239, 246, 255, 0.8) 48%, #ffffff 100%),
        #ffffff;
}

.crm-header::before {
    display: none;
}

.header-copy {
    max-width: 820px;
}

.eyebrow {
    margin: 0 0 8px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--crm-green-dark);
    font-size: 0.76rem;
    font-weight: 900;
    letter-spacing: 0;
    text-transform: uppercase;
}

.crm-header h1 {
    margin: 0;
    color: #0f172a;
    font-size: 2rem;
    line-height: 1.1;
    font-weight: 920;
    letter-spacing: 0;
}

.subtitle {
    max-width: 760px;
    margin: 8px 0 0;
    color: var(--crm-muted);
    line-height: 1.5;
    font-size: 0.96rem;
}

.header-facts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 16px;
}

.header-facts span {
    min-height: 34px;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    border: 1px solid rgba(148, 163, 184, 0.28);
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.82);
    color: var(--crm-muted);
    padding: 0 11px;
    font-size: 0.82rem;
    font-weight: 800;
}

.header-facts strong {
    color: #0f172a;
    font-size: 0.96rem;
}

.header-status {
    display: flex;
    align-items: flex-end;
    justify-content: flex-end;
    gap: 10px;
    flex-wrap: wrap;
}

.live-pill,
.sync-status {
    min-height: 38px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    border: 1px solid #bfdbfe;
    border-radius: 8px;
    background: #eff6ff;
    color: #1d4ed8;
    padding: 0 12px;
    font-size: 0.84rem;
    font-weight: 860;
}

.status-box {
    min-width: 232px;
    display: grid;
    grid-template-columns: 14px minmax(0, 1fr);
    align-items: center;
    gap: 11px;
    border: 1px solid #bbf7d0;
    border-radius: 8px;
    background: #f0fdf4;
    padding: 12px;
}

.status-label,
.status-detail {
    margin: 0;
}

.status-label {
    color: #0f172a;
    font-weight: 900;
}

.status-detail {
    color: var(--crm-muted);
    font-size: 0.8rem;
}

.status-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #94a3b8;
    box-shadow: 0 0 0 4px rgba(148, 163, 184, 0.16);
}

.status-dot.ok {
    background: #16a34a;
    box-shadow: 0 0 0 4px rgba(22, 163, 74, 0.16);
}

.status-dot.testing {
    background: #f59e0b;
    box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.16);
}

.status-dot.error {
    background: #dc2626;
    box-shadow: 0 0 0 4px rgba(220, 38, 38, 0.16);
}

.notice {
    margin: 14px 0 0;
    border-radius: 8px;
    box-shadow: none;
}

.summary-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(160px, 1fr));
    gap: 12px;
    margin: 16px 0;
}

.summary-card {
    min-height: 82px;
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    align-items: center;
    gap: 13px;
    border: 1px solid var(--crm-border);
    border-left: 4px solid transparent;
    border-radius: 8px;
    background: #ffffff;
    padding: 14px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.summary-card.green {
    border-left-color: #16a34a;
}

.summary-card.amber {
    border-left-color: #f59e0b;
}

.summary-card.blue {
    border-left-color: var(--crm-blue);
}

.summary-card.ink {
    border-left-color: #475569;
}

.summary-card > span {
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
}

.summary-card.green > span {
    background: #dcfce7;
    color: #15803d;
}

.summary-card.amber > span {
    background: #fef3c7;
    color: var(--crm-amber);
}

.summary-card.blue > span {
    background: #dbeafe;
    color: #1d4ed8;
}

.summary-card.ink > span {
    background: #e2e8f0;
    color: #334155;
}

.summary-card p,
.summary-card strong {
    margin: 0;
}

.summary-card p {
    color: var(--crm-muted);
    font-size: 0.76rem;
    font-weight: 900;
    text-transform: uppercase;
}

.summary-card strong {
    display: block;
    margin-top: 3px;
    color: #0f172a;
    font-size: 1.52rem;
    line-height: 1.05;
    font-weight: 920;
}

.panel,
.professional-surface {
    padding: 20px;
}

.section-toolbar {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
}

.section-toolbar h2,
.section-toolbar h3,
.inbox-command-bar h2,
.panel-heading h3 {
    margin: 0;
    color: #0f172a;
    font-weight: 920;
    letter-spacing: 0;
}

.section-toolbar h2,
.inbox-command-bar h2 {
    font-size: 1.24rem;
}

.section-toolbar h3,
.panel-heading h3 {
    font-size: 1rem;
}

.section-toolbar p,
.inbox-command-bar p,
.panel-heading p {
    margin: 4px 0 0;
    color: var(--crm-muted);
    font-size: 0.86rem;
}

.toolbar-actions,
.header-actions,
.row-actions,
.filter-row,
.action-row,
.date-filters {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}

.primary-btn,
.secondary-btn,
.danger-btn,
.quick-replies button,
.text-btn {
    min-height: 38px;
    border-radius: 8px;
    border: 1px solid transparent;
    padding: 0 13px;
    font-size: 0.86rem;
    font-weight: 860;
    line-height: 1.15;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}

.primary-btn {
    background: var(--crm-green);
    border-color: var(--crm-green);
    color: #ffffff;
    box-shadow: 0 8px 18px rgba(17, 128, 86, 0.18);
}

.primary-btn:hover:not(:disabled) {
    background: #0f704b;
    border-color: #0f704b;
}

.secondary-btn {
    background: #ffffff;
    border-color: #ccd6e2;
    color: var(--crm-muted-strong);
    box-shadow: none;
}

.secondary-btn:hover:not(:disabled),
.quick-replies button:hover:not(:disabled),
.text-btn:hover:not(:disabled) {
    background: #f1f5f9;
    border-color: #aebdcb;
    color: #0f172a;
    transform: none;
}

.danger-btn {
    background: #fff1f2;
    border-color: #fecdd3;
    color: var(--crm-red);
    box-shadow: none;
}

.danger-btn:hover:not(:disabled) {
    background: #ffe4e6;
    border-color: #fda4af;
    transform: none;
}

.primary-btn:disabled,
.secondary-btn:disabled,
.danger-btn:disabled,
.quick-replies button:disabled,
.link-preview button:disabled {
    opacity: 0.54;
    cursor: not-allowed;
    box-shadow: none;
}

.action-btn,
.icon-text-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
}

.icon-btn {
    width: 38px;
    min-width: 38px;
    min-height: 38px;
    padding: 0;
}

.sound-toggle.active {
    border-color: #12804f;
    background: #ecfdf5;
    color: #0f704b;
}

input,
select,
textarea {
    width: 100%;
    min-height: 40px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #ffffff;
    color: #0f172a;
    padding: 9px 11px;
    font-size: 0.9rem;
    line-height: 1.35;
}

input:focus,
select:focus,
textarea:focus {
    border-color: var(--crm-green);
    box-shadow: 0 0 0 3px rgba(17, 128, 86, 0.13);
}

label span,
.status-list span,
.profile-facts span,
.template-form label > span,
.campaign-insights span,
.template-stats span,
.campaign-schedule-facts span,
.campaign-row-facts span,
.readiness-card span {
    color: var(--crm-muted);
    font-size: 0.73rem;
    font-weight: 900;
    letter-spacing: 0;
    text-transform: uppercase;
}

.inbox-layout {
    display: grid;
    grid-template-columns: minmax(310px, 380px) minmax(0, 1fr);
    grid-auto-rows: auto;
    gap: 14px;
    align-items: start;
}

.inbox-command-bar {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 14px 16px;
}

.quick-chat-card {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: 1fr;
    gap: 14px;
    padding: 16px;
}

.quick-chat-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--crm-border-soft);
}

.quick-chat-fields {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
}

.quick-chat-template {
    display: grid;
    grid-template-columns: minmax(200px, 1fr) minmax(180px, 1fr) 100px minmax(180px, 1fr) auto;
    gap: 10px;
    align-items: end;
    padding-top: 12px;
    border-top: 1px solid var(--crm-border-soft);
}

.quick-chat-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid var(--crm-border-soft);
}

.conversation-panel,
.chat-panel {
    position: sticky;
    top: 24px;
    height: calc(100vh - 48px);
    min-height: 650px;
    max-height: 920px;
    overflow: hidden;
}

.conversation-panel {
    display: flex;
    flex-direction: column;
    padding: 0;
}

.panel-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 15px 15px 12px;
    margin: 0;
    border-bottom: 1px solid var(--crm-border-soft);
}

.filter-stack {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 12px 15px;
    border: 0;
    border-bottom: 1px solid var(--crm-border-soft);
    border-radius: 0;
    background: #f8fafc;
}

.filter-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.filter-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.filter-actions .secondary-btn.active,
.new-chat-toggle.active {
    background: #0f172a;
    border-color: #0f172a;
    color: #ffffff;
}

.conversation-panel > .empty-state {
    margin: 12px 15px;
}

.conversation-item {
    width: calc(100% - 30px);
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    gap: 11px;
    margin: 10px 15px 0;
    padding: 11px;
    border: 1px solid var(--crm-border-soft);
    border-radius: 8px;
    background: #ffffff;
    color: var(--crm-text);
    text-align: left;
    cursor: pointer;
    box-shadow: none;
}

.conversation-item:hover {
    border-color: #bbf7d0;
    background: #fbfefd;
    box-shadow: none;
}

.conversation-item.active {
    border-color: #86efac;
    background: #f0fdf4;
    box-shadow: inset 4px 0 0 var(--crm-green);
}

.conversation-item.unread:not(.active) {
    border-color: #bfdbfe;
    box-shadow: inset 4px 0 0 var(--crm-blue);
}

.conversation-copy,
.conversation-top {
    min-width: 0;
}

.conversation-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.conversation-top strong,
.conversation-copy p {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.conversation-top strong {
    color: #0f172a;
    font-weight: 900;
}

.conversation-top span {
    flex: 0 0 auto;
    color: var(--crm-muted);
    font-size: 0.72rem;
    font-weight: 750;
}

.conversation-copy p {
    margin: 4px 0 0;
    color: var(--crm-muted);
    font-size: 0.84rem;
    line-height: 1.35;
}

.avatar {
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid #bfdbfe;
    border-radius: 50%;
    background: #eff6ff;
    color: #1d4ed8;
    font-weight: 900;
}

.avatar.large {
    width: 48px;
    height: 48px;
    flex: 0 0 48px;
}

.chip-row,
.triage-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
}

.chip {
    min-height: 22px;
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    background: #eef2f7;
    color: #475569;
    padding: 2px 8px;
    font-size: 0.7rem;
    font-weight: 860;
    line-height: 1;
    max-width: 100%;
}

.chip.open,
.chip.sent,
.chip.approved,
.chip.completed {
    background: #dcfce7;
    color: #166534;
}

.chip.unread {
    background: var(--crm-blue);
    color: #ffffff;
}

.chip.closed,
.chip.failed,
.chip.rejected,
.chip.skipped,
.chip.completed_with_errors,
.chip.canceled {
    background: #ffe4e6;
    color: #9f1239;
}

.chip.unknown,
.chip.draft,
.chip.sending,
.chip.scheduled,
.chip.running {
    background: #fef3c7;
    color: #92400e;
}

.chat-panel {
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 0;
}

.chat-header {
    min-height: 72px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--crm-border-soft);
    background: #ffffff;
}

.chat-title {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 12px;
}

.chat-title h2 {
    margin: 0;
    color: #0f172a;
    font-size: 1.1rem;
    line-height: 1.2;
    font-weight: 920;
}

.chat-title p {
    margin: 3px 0 0;
    color: var(--crm-muted);
    font-size: 0.82rem;
    overflow-wrap: anywhere;
}

.triage-strip {
    flex: 0 0 auto;
    padding: 12px 16px;
    border-bottom: 1px solid var(--crm-border-soft);
    background: #f8fafc;
}

.triage-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin-top: 10px;
}

.triage-grid input,
.triage-grid select {
    min-height: 36px;
    padding: 7px 9px;
    font-size: 0.84rem;
}

.window-warning,
.composer-warning {
    margin: 10px 16px 0;
    border-radius: 8px;
    padding: 10px 12px;
    font-size: 0.84rem;
    font-weight: 820;
}

.window-warning {
    border: 1px solid #fde68a;
    background: #fffbeb;
    color: #92400e;
}

.action-warning {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
}

.action-warning .secondary-btn {
    min-height: 34px;
    padding: 7px 12px;
}

.composer-warning {
    border: 1px solid #fecdd3;
    background: #fff1f2;
    color: #9f1239;
}

.message-list {
    flex: 1 1 auto;
    min-height: 300px;
    max-height: none;
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-y: auto;
    padding: 18px 18px 16px;
    background:
        linear-gradient(180deg, rgba(255, 255, 255, 0.42), rgba(255, 255, 255, 0.18)),
        #eef4f7;
}

.message-bubble {
    max-width: min(68%, 680px);
    align-self: flex-start;
    border: 1px solid #dbe3ec;
    border-radius: 8px;
    background: #ffffff;
    color: #111827;
    padding: 10px 12px 8px;
    box-shadow: 0 8px 18px rgba(15, 23, 42, 0.06);
}

.message-bubble.outbound {
    align-self: flex-end;
    border-color: #a7f3d0;
    background: #dcfce7;
}

.message-bubble p {
    margin: 0;
    color: #111827;
    line-height: 1.48;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.message-meta {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
    color: var(--crm-muted);
    font-size: 0.72rem;
}

.quick-replies {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: nowrap;
    gap: 8px;
    overflow-x: auto;
    margin: 0;
    padding: 10px 16px;
    border-top: 1px solid var(--crm-border-soft);
    background: #ffffff;
}

.quick-replies button {
    flex: 0 0 auto;
    max-width: 340px;
    min-height: 34px;
    border-color: #bfdbfe;
    background: #eff6ff;
    color: #1d4ed8;
    padding: 0 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.composer {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 126px;
    gap: 10px;
    align-items: stretch;
    padding: 10px 16px;
    border-top: 1px solid var(--crm-border-soft);
    background: #ffffff;
}

.composer-shell {
    position: relative;
    min-width: 0;
}

.composer-shell textarea {
    min-height: 52px;
    max-height: 130px;
    padding-right: 90px;
    resize: vertical;
}

.composer-tools {
    position: absolute;
    top: 6px;
    right: 6px;
    display: flex;
    gap: 6px;
}

.composer-tools .icon-btn {
    width: 32px;
    min-width: 32px;
    min-height: 32px;
    background: #ffffff;
}

.composer > .primary-btn {
    min-height: 52px;
    white-space: nowrap;
}

.template-send {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: minmax(160px, 0.8fr) 98px minmax(0, 1fr) 130px;
    gap: 8px;
    margin: 0;
    padding: 9px 16px 12px;
    border-top: 1px solid var(--crm-border-soft);
    background: #fbfcfe;
}

.template-send select,
.template-send input,
.template-send button {
    min-height: 36px;
    font-size: 0.84rem;
}

.team-notes {
    flex: 0 0 auto;
    padding: 10px 16px 12px;
    border-top: 1px solid var(--crm-border-soft);
    background: #ffffff;
}

.notes-composer {
    display: grid;
    grid-template-columns: 126px minmax(0, 1fr) 100px;
    gap: 8px;
    align-items: end;
}

.notes-composer h3,
.notes-composer p {
    margin: 0;
}

.notes-composer h3 {
    color: #0f172a;
    font-size: 0.9rem;
    font-weight: 920;
}

.notes-composer p {
    color: var(--crm-muted);
    font-size: 0.76rem;
}

.notes-list {
    max-height: 88px;
    display: grid;
    gap: 6px;
    overflow-y: auto;
    margin-top: 8px;
}

.notes-list article {
    border: 1px solid var(--crm-border-soft);
    border-radius: 8px;
    background: #fbfcfe;
    padding: 8px 10px;
}

.notes-list article p {
    margin: 0;
    color: #1f2937;
    line-height: 1.35;
}

.notes-list span {
    display: block;
    margin-top: 4px;
    color: var(--crm-muted);
    font-size: 0.72rem;
}

.contact-editor {
    display: grid;
    grid-template-columns: repeat(6, minmax(120px, 1fr));
    gap: 10px;
    margin-bottom: 14px;
}

.contact-filters {
    display: grid;
    grid-template-columns: minmax(190px, 1fr) 150px 150px minmax(130px, 0.7fr) 108px;
    gap: 10px;
    margin-bottom: 16px;
}

.table-wrap {
    overflow: auto;
    border: 1px solid var(--crm-border);
    border-radius: 8px;
    background: #ffffff;
}

table {
    width: 100%;
    min-width: 1000px;
    border-collapse: collapse;
}

thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: #f8fafc;
}

th,
td {
    border-bottom: 1px solid var(--crm-border-soft);
    padding: 10px 11px;
    color: #1f2937;
    text-align: left;
    font-size: 0.84rem;
    vertical-align: middle;
}

th {
    color: #475569;
    font-size: 0.72rem;
    font-weight: 920;
    text-transform: uppercase;
}

tbody tr:hover {
    background: #f8fafc;
}

td input,
th input {
    width: 16px;
    height: 16px;
    min-height: 16px;
    padding: 0;
}

.templates-grid,
.campaigns-grid,
.usage-columns,
.limits-grid,
.analytics-grid,
.automation-list {
    gap: 14px;
}

.analytics-card,
.campaign-insights article,
.template-stats article,
.campaign-row-facts p,
.campaign-summary article,
.campaign-stats p {
    border: 1px solid var(--crm-border-soft);
    border-radius: 8px;
    background: #f8fafc;
    box-shadow: none;
}

.analytics-card strong,
.campaign-insights strong,
.template-stats strong,
.campaign-summary strong {
    color: #0f172a;
    font-weight: 920;
}

.template-row,
.automation-row,
.campaign-row {
    border: 1px solid var(--crm-border-soft);
    border-radius: 8px;
    background: #ffffff;
    box-shadow: none;
}

.template-actions,
.campaign-actions {
    justify-content: flex-end;
}

.live-toast {
    border: 1px solid #bbf7d0;
    border-radius: 8px;
    box-shadow: var(--crm-shadow);
}

.empty-state {
    border: 1px dashed #cbd5e1;
    border-radius: 8px;
    background: #f8fafc;
    color: var(--crm-muted);
    padding: 18px;
    text-align: center;
    font-weight: 820;
}

.empty-state.tall {
    min-height: 220px;
    display: grid;
    place-items: center;
}

@media (max-width: 1100px) {
    .crm-shell {
        grid-template-columns: 1fr;
    }

    .crm-sidebar {
        position: sticky;
        top: 0;
        z-index: 20;
        height: auto;
        min-height: 0;
        display: grid;
        grid-template-columns: minmax(210px, auto) minmax(0, 1fr) minmax(170px, auto);
        align-items: center;
        gap: 12px;
        padding: 10px 12px;
    }

    .sidebar-nav {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding-bottom: 2px;
    }

    .sidebar-nav button {
        width: auto;
        min-width: max-content;
        grid-template-columns: 20px auto auto;
    }

    .sidebar-status {
        margin-top: 0;
    }

    .crm-page {
        padding-top: 18px;
    }

    .crm-header {
        grid-template-columns: 1fr;
    }

    .header-status {
        justify-content: flex-start;
    }

    .campaign-hero,
    .campaign-preview-panel {
        grid-template-columns: 1fr;
    }

    .campaign-fields,
    .campaign-insights,
    .template-stats,
    .campaign-row-facts {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 640px) {
    .crm-sidebar {
        grid-template-columns: 1fr;
    }

    .sidebar-brand {
        min-height: 50px;
    }

    .sidebar-status {
        display: none;
    }

    .crm-page {
        padding: 14px 10px 28px;
    }

    .crm-header {
        padding: 18px;
    }

    .crm-header h1 {
        font-size: 1.58rem;
    }

    .header-status,
    .toolbar-actions,
    .header-actions,
    .quick-chat-header,
    .section-toolbar {
        align-items: stretch;
        flex-direction: column;
    }

    .live-pill,
    .status-box,
    .sync-status,
    .toolbar-actions > *,
    .header-actions > * {
        width: 100%;
    }

    .summary-strip,
    .quick-chat-fields,
    .quick-chat-template,
    .inbox-layout,
    .triage-grid,
    .composer,
    .template-send,
    .notes-composer,
    .contact-editor,
    .contact-filters {
        grid-template-columns: 1fr;
    }

    .conversation-panel,
    .chat-panel {
        position: static;
        height: auto;
        min-height: auto;
        max-height: none;
    }

    .chat-panel {
        min-height: 680px;
    }

    .message-list {
        min-height: 360px;
        padding: 14px;
    }

    .message-bubble {
        max-width: 92%;
    }

    .quick-replies {
        flex-wrap: wrap;
    }

    .quick-replies button {
        max-width: 100%;
        white-space: normal;
    }

    .quick-chat-fields .span-2,
    .span-2 {
        grid-column: span 1;
    }

    .professional-surface {
        padding: 14px;
    }

    .campaign-fields,
    .campaign-insights,
    .template-stats,
    .campaign-row-facts,
    .template-form-row,
    .template-form-actions,
    .template-presets {
        grid-template-columns: 1fr;
    }

    .campaign-contact-row {
        grid-template-columns: 18px minmax(0, 1fr);
    }

    .recipient-meta {
        grid-column: 2;
        justify-content: flex-start;
    }
}

/* Professional polish for CRM typography, boxes, controls, and API limits. */
.crm-shell {
    --crm-border: #d7e0ea;
    --crm-border-soft: #e6ecf3;
    --crm-control: #cfd8e3;
    --crm-control-hover: #aebdcb;
    --crm-card-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    --crm-font: "Segoe UI Variable", "Inter", "Segoe UI", Arial, sans-serif;
    font-family: var(--crm-font);
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
}

.crm-shell button,
.crm-shell input,
.crm-shell select,
.crm-shell textarea,
.crm-shell table {
    font-family: inherit;
    letter-spacing: 0;
}

.crm-shell h1,
.crm-shell h2,
.crm-shell h3,
.crm-shell strong {
    letter-spacing: 0;
}

.crm-header,
.panel,
.conversation-panel,
.chat-panel,
.profile-panel,
.inbox-command-bar,
.quick-chat-card,
.professional-surface,
.usage-panel,
.summary-card,
.analytics-card,
.campaign-row,
.template-row,
.automation-row {
    border-color: var(--crm-border);
    box-shadow: var(--crm-card-shadow);
}

.crm-header h1,
.section-toolbar h2,
.inbox-command-bar h2 {
    font-weight: 800;
}

.section-toolbar h3,
.panel-heading h3,
.template-form-header h3,
.campaign-hero h2,
.launch-checklist h3 {
    font-weight: 760;
}

.primary-btn,
.secondary-btn,
.danger-btn,
.quick-replies button,
.text-btn,
.sidebar-nav button {
    font-weight: 700;
}

input,
select,
textarea {
    border-color: var(--crm-control);
    background: #ffffff;
    color: #0f172a;
    font-weight: 500;
    box-shadow: inset 0 1px 0 rgba(15, 23, 42, 0.02);
}

input:hover,
select:hover,
textarea:hover {
    border-color: var(--crm-control-hover);
}

input::placeholder,
textarea::placeholder {
    color: #94a3b8;
}

input[type="checkbox"] {
    width: 16px;
    height: 16px;
    min-width: 16px;
    min-height: 16px;
    padding: 0;
    accent-color: var(--crm-green);
    cursor: pointer;
    box-shadow: none;
}

.check-row,
.switch-row,
.campaign-contact-row {
    cursor: pointer;
}

.check-row > span,
.switch-row > span {
    color: var(--crm-muted-strong);
    font-size: 0.86rem;
    font-weight: 650;
    line-height: 1.35;
    text-transform: none;
}

label span,
.status-list span,
.profile-facts span,
.template-form label > span,
.campaign-insights span,
.template-stats span,
.campaign-schedule-facts span,
.campaign-row-facts span,
.readiness-card span,
.summary-card p,
th {
    font-weight: 700;
}

.limits-panel {
    display: block;
}

.limits-toolbar {
    align-items: center;
}

.limit-health-strip,
.limit-parameter-sections {
    display: grid;
    gap: 14px;
}

.limit-health-strip {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin: 4px 0 14px;
}

.limit-health-card,
.limit-card {
    border: 1px solid var(--crm-border-soft);
    border-left: 4px solid #cbd5e1;
    border-radius: 8px;
    background: linear-gradient(180deg, #ffffff 0%, #fbfcfe 100%);
    padding: 14px;
}

.limit-health-card {
    min-height: 88px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
}

.limit-health-card span,
.limit-card span,
.parameter-row span {
    color: var(--crm-muted);
    font-size: 0.72rem;
    font-weight: 700;
    line-height: 1.25;
    text-transform: uppercase;
}

.limit-health-card strong {
    display: block;
    margin-top: 7px;
    color: #0f172a;
    font-size: 1.08rem;
    font-weight: 800;
    line-height: 1.15;
    overflow-wrap: anywhere;
}

.limit-health-card small,
.limit-card small {
    display: block;
    margin-top: 7px;
    color: var(--crm-muted);
    font-size: 0.78rem;
    font-weight: 550;
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.limit-health-card.primary,
.limit-card.primary {
    border-left-color: var(--crm-green);
}

.limit-health-card.success,
.limit-card.success {
    border-left-color: #16a34a;
    background: linear-gradient(180deg, #ffffff 0%, #f0fdf4 100%);
}

.limit-health-card.warning,
.limit-card.warning {
    border-left-color: #f59e0b;
    background: linear-gradient(180deg, #ffffff 0%, #fffbeb 100%);
}

.limit-health-card.danger,
.limit-card.danger {
    border-left-color: var(--crm-red);
    background: linear-gradient(180deg, #ffffff 0%, #fff1f2 100%);
}

.limit-health-card.neutral,
.limit-card.neutral {
    border-left-color: #94a3b8;
}

.limits-panel .limit-overview-grid {
    grid-template-columns: repeat(4, minmax(180px, 1fr));
    margin-top: 0;
}

.limit-card {
    min-height: 118px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
}

.limit-card strong {
    display: block;
    margin-top: 8px;
    color: #0f172a;
    font-size: 1.32rem;
    font-weight: 800;
    line-height: 1.18;
    overflow-wrap: anywhere;
}

.usage-columns {
    margin-top: 18px;
}

.usage-panel {
    background: #ffffff;
}

.usage-row span {
    color: var(--crm-muted);
    font-size: 0.78rem;
    font-weight: 650;
}

.usage-row strong {
    font-weight: 700;
}

.limit-parameter-sections {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 18px;
}

.limit-parameter-panel {
    padding: 0;
    overflow: hidden;
}

.limit-parameter-panel .section-toolbar {
    margin: 0;
    padding: 14px 16px;
    border-bottom: 1px solid var(--crm-border-soft);
    background: #fbfcfe;
}

.parameter-row {
    display: grid;
    grid-template-columns: minmax(142px, 0.45fr) minmax(0, 1fr);
    gap: 14px;
    align-items: start;
    padding: 10px 16px;
    border-top: 1px solid var(--crm-border-soft);
}

.limit-parameter-panel .section-toolbar + .parameter-row {
    border-top: 0;
}

.parameter-row strong {
    color: #111827;
    font-family: "Cascadia Mono", "Consolas", "SFMono-Regular", monospace;
    font-size: 0.8rem;
    font-weight: 600;
    line-height: 1.4;
    text-align: right;
    overflow-wrap: anywhere;
}

.campaign-import-zone {
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    min-height: 78px;
    margin-bottom: 12px;
    padding: 13px 14px;
    border: 1px dashed #9db3c8;
    border-radius: 8px;
    background: #f8fbff;
    color: #183049;
    cursor: pointer;
    transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
}

.campaign-import-zone.dragging,
.campaign-import-zone:hover,
.campaign-import-zone:focus-visible {
    border-color: #12804f;
    background: #f0fdf4;
    box-shadow: 0 0 0 3px rgba(18, 128, 79, 0.1);
    outline: none;
}

.campaign-import-zone.loaded {
    border-style: solid;
}

.campaign-import-zone > .app-icon {
    width: 38px;
    height: 38px;
    padding: 8px;
    border-radius: 8px;
    background: #e8f5ee;
    color: #107a4b;
}

.campaign-import-zone span {
    min-width: 0;
}

.campaign-import-zone strong,
.campaign-import-zone small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.campaign-import-zone strong {
    color: #111827;
    font-size: 0.94rem;
    font-weight: 850;
}

.campaign-import-zone small {
    margin-top: 3px;
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 650;
}

.campaign-range-panel {
    display: grid;
    grid-template-columns: minmax(120px, 1fr) minmax(120px, 1fr) minmax(110px, 0.7fr);
    gap: 10px;
    align-items: end;
    margin-bottom: 12px;
    padding: 12px;
    border: 1px solid #dce7f0;
    border-radius: 8px;
    background: #fbfcfe;
}

.campaign-range-panel label {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.campaign-range-panel label > span,
.campaign-range-count span,
.campaign-range-count small,
.campaign-import-preview-head span,
.campaign-import-preview-head small {
    color: #64748b;
    font-size: 0.74rem;
    font-weight: 800;
    letter-spacing: 0;
    text-transform: uppercase;
}

.campaign-range-panel input {
    width: 100%;
    min-height: 38px;
}

.campaign-range-count {
    min-height: 58px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 8px 10px;
    border: 1px solid #bfdbfe;
    border-radius: 8px;
    background: #eff6ff;
    text-align: center;
}

.campaign-range-count strong {
    color: #1d4ed8;
    font-size: 1.18rem;
    line-height: 1.1;
}

.campaign-import-preview {
    margin-bottom: 12px;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #ffffff;
    overflow: hidden;
}

.campaign-import-preview-head {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 12px;
    border-bottom: 1px solid #e2e8f0;
    background: #f8fafc;
}

.campaign-import-preview-list {
    max-height: 190px;
    overflow-y: auto;
}

.campaign-import-preview-row {
    display: grid;
    grid-template-columns: 38px minmax(112px, 0.42fr) minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    min-height: 38px;
    padding: 8px 12px;
    border-top: 1px solid #f1f5f9;
}

.campaign-import-preview-row:first-child {
    border-top: 0;
}

.campaign-import-preview-row span {
    color: #94a3b8;
    font-family: "Cascadia Mono", "Consolas", "SFMono-Regular", monospace;
    font-size: 0.78rem;
    font-weight: 700;
}

.campaign-import-preview-row strong {
    color: #0f172a;
    font-family: "Cascadia Mono", "Consolas", "SFMono-Regular", monospace;
    font-size: 0.82rem;
    overflow-wrap: anywhere;
}

.campaign-import-preview-row small {
    min-width: 0;
    color: #64748b;
    font-size: 0.8rem;
    font-weight: 650;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.campaign-import-overflow {
    margin: 0;
    padding: 8px 12px;
    border-top: 1px solid #e2e8f0;
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 750;
}

/* Current WhatsApp CRM polish. Keep these overrides late to win over older screen styles above. */
.crm-shell {
    --crm-bg: #eef3f8;
    --crm-surface: #ffffff;
    --crm-panel: #f8fafc;
    --crm-border: #cfd9e5;
    --crm-border-soft: #e5ebf2;
    --crm-text: #111827;
    --crm-muted: #64748b;
    --crm-muted-strong: #334155;
    --crm-green: #0f7a4d;
    --crm-green-dark: #07543a;
    --crm-blue: #1f5fbf;
    --crm-amber: #b45309;
    --crm-red: #be123c;
    --crm-shadow: 0 16px 36px rgba(15, 23, 42, 0.08);
    background:
        linear-gradient(180deg, #f8fafc 0%, #eef3f8 42%, #f5f7fb 100%),
        var(--crm-bg);
}

.crm-sidebar {
    background:
        linear-gradient(180deg, #111827 0%, #101827 54%, #083d31 100%);
    border-right-color: rgba(203, 213, 225, 0.18);
}

.brand-mark {
    background: linear-gradient(135deg, #16a34a 0%, #0f766e 100%);
    box-shadow: 0 12px 26px rgba(15, 118, 110, 0.28);
}

.sidebar-nav button {
    min-height: 44px;
    color: #cbd5e1;
}

.sidebar-nav button.active {
    background: #ffffff;
    border-color: rgba(187, 247, 208, 0.86);
    color: var(--crm-green-dark);
    box-shadow: 0 10px 24px rgba(15, 23, 42, 0.12);
}

.crm-page {
    padding: 22px clamp(18px, 2.4vw, 38px) 46px;
}

.crm-header {
    border-color: #cbd7e3;
    background:
        linear-gradient(135deg, rgba(240, 253, 244, 0.96) 0%, rgba(239, 246, 255, 0.92) 54%, #ffffff 100%);
    box-shadow: var(--crm-shadow);
}

.crm-header h1 {
    font-size: clamp(1.72rem, 2.4vw, 2.28rem);
}

.summary-strip {
    margin: 16px 0 20px;
}

.summary-card {
    min-height: 88px;
    border-color: var(--crm-border);
    background: linear-gradient(180deg, #ffffff 0%, #fbfcfe 100%);
}

.panel,
.professional-surface,
.conversation-panel,
.chat-panel,
.profile-panel,
.usage-panel {
    border-color: var(--crm-border);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 28px rgba(15, 23, 42, 0.04);
}

.primary-btn,
.secondary-btn,
.danger-btn,
.text-btn {
    transition: transform 0.12s ease, background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.primary-btn:hover:not(:disabled),
.secondary-btn:hover:not(:disabled),
.danger-btn:hover:not(:disabled),
.text-btn:hover:not(:disabled) {
    transform: translateY(-1px);
}

.primary-btn {
    background: linear-gradient(135deg, #0f7a4d 0%, #0f766e 100%);
    box-shadow: 0 10px 22px rgba(15, 122, 77, 0.18);
}

.secondary-btn {
    border: 1px solid #cbd5e1;
    background: #ffffff;
    color: #1f2937;
}

.campaigns-grid {
    grid-template-columns: minmax(460px, 0.98fr) minmax(420px, 1.02fr);
    align-items: start;
    gap: 20px;
}

.campaign-builder,
.campaign-history {
    gap: 16px;
}

.campaign-hero {
    position: relative;
    align-items: center;
    padding: 18px;
    border: 1px solid #d6e4ef;
    border-radius: 8px;
    background:
        linear-gradient(135deg, #ffffff 0%, #eef8f3 50%, #eff6ff 100%);
    overflow: hidden;
}

.campaign-hero h2 {
    color: #0f172a;
    font-size: clamp(1.22rem, 1.7vw, 1.58rem);
    line-height: 1.16;
}

.readiness-card {
    background: #ffffff;
    box-shadow: inset 0 0 0 1px rgba(203, 213, 225, 0.5);
}

.readiness-card.ready {
    background: #ecfdf5;
    box-shadow: inset 0 0 0 1px rgba(22, 163, 74, 0.24);
}

.campaign-insights article,
.campaign-summary article,
.campaign-stats p,
.campaign-row-facts p,
.campaign-schedule-facts p {
    background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
    border-color: var(--crm-border-soft);
}

.campaign-insights article.success {
    background: linear-gradient(180deg, #ffffff 0%, #ecfdf5 100%);
}

.campaign-insights article.warning {
    background: linear-gradient(180deg, #ffffff 0%, #fffbeb 100%);
}

.campaign-insights article.danger {
    background: linear-gradient(180deg, #ffffff 0%, #fff1f2 100%);
}

.campaign-mode-toggle button {
    min-height: 48px;
    background: #ffffff;
}

.campaign-mode-toggle button.active {
    background: #ecfdf5;
    box-shadow: inset 0 0 0 1px rgba(22, 163, 74, 0.18);
}

.campaign-preview-panel,
.template-preview-panel,
.campaign-media-panel {
    background: #fbfcfe;
    border-color: var(--crm-border);
}

.whatsapp-preview-bubble {
    border-color: rgba(15, 122, 77, 0.24);
    background:
        linear-gradient(180deg, #ecfdf5 0%, #dcfce7 100%);
    box-shadow: 0 8px 18px rgba(15, 122, 77, 0.08);
}

.campaign-contact-list {
    border-color: var(--crm-border);
    background: #ffffff;
}

.campaign-contact-row {
    min-height: 58px;
    border-color: #edf2f7;
    transition: background 0.14s ease;
}

.campaign-contact-row:hover {
    background: #f8fafc;
}

.campaign-import-zone {
    background: #ffffff;
}

.campaign-row {
    position: relative;
    border-left: 4px solid #94a3b8;
    background: linear-gradient(180deg, #ffffff 0%, #fbfcfe 100%);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 28px rgba(15, 23, 42, 0.04);
}

.campaign-history-header {
    align-items: flex-start;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--crm-border-soft);
}

.campaign-history-header .eyebrow {
    margin-bottom: 4px;
}

.campaign-history-overview {
    display: grid;
    gap: 12px;
    padding: 12px;
    border: 1px solid var(--crm-border-soft);
    border-radius: 8px;
    background: #f8fafc;
}

.campaign-history-overview .campaign-summary,
.campaign-history-overview .launch-checklist {
    margin: 0;
}

.campaign-history-list {
    display: grid;
    gap: 12px;
}

.campaign-row-title {
    min-width: 0;
}

.campaign-row-controls {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 8px;
}

.campaign-remove-btn {
    width: 34px;
    height: 34px;
    min-width: 34px;
    min-height: 34px;
    border-color: #fecdd3;
    background: #fff1f2;
    color: var(--crm-red);
}

.campaign-remove-btn:hover:not(:disabled) {
    border-color: #fda4af;
    background: #ffe4e6;
    color: #9f1239;
}

.campaign-row.scheduled {
    border-left-color: var(--crm-blue);
}

.campaign-row.running {
    border-left-color: #0f766e;
}

.campaign-row.completed {
    border-left-color: #16a34a;
}

.campaign-row.completed_with_errors,
.campaign-row.needs_retry {
    border-left-color: var(--crm-amber);
}

.campaign-row.canceled {
    border-left-color: var(--crm-red);
}

.campaign-progress {
    height: 10px;
    background: #e8eef5;
}

.campaign-progress span {
    background: linear-gradient(90deg, #16a34a 0%, #0f766e 100%);
}

.campaign-row.completed_with_errors .campaign-progress span,
.campaign-row.needs_retry .campaign-progress span {
    background: linear-gradient(90deg, #f59e0b 0%, #d97706 100%);
}

.campaign-actions {
    justify-content: flex-end;
    margin-top: 2px;
}

.chip.needs_retry {
    background: #fffbeb;
    color: #92400e;
}

.campaign-recipients {
    border-top-color: var(--crm-border-soft);
}

.campaign-recipient-row {
    min-height: 38px;
}

.campaign-delivery-panel {
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    min-height: 72px;
    padding: 12px 14px;
    border: 1px solid #ccd9e6;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.campaign-delivery-panel.immediate {
    border-color: #a7d9bd;
    background: linear-gradient(180deg, #ffffff 0%, #f1fbf5 100%);
}

.campaign-delivery-panel > .app-icon {
    width: 42px;
    height: 42px;
    padding: 10px;
    border-radius: 8px;
    background: #eef6ff;
    color: #1f5fbf;
}

.campaign-delivery-panel.immediate > .app-icon {
    background: #e7f7ee;
    color: #0f7a4d;
}

.campaign-delivery-panel strong,
.campaign-delivery-panel small {
    display: block;
    min-width: 0;
}

.campaign-delivery-panel strong {
    color: #0f172a;
    font-size: 0.96rem;
    font-weight: 850;
}

.campaign-delivery-panel small {
    margin-top: 3px;
    color: #52657b;
    font-size: 0.82rem;
    font-weight: 620;
    line-height: 1.35;
}

.campaign-delivery-panel em {
    min-width: 92px;
    border: 1px solid #cbd5e1;
    border-radius: 999px;
    background: #f8fafc;
    color: #334155;
    font-size: 0.76rem;
    font-style: normal;
    font-weight: 850;
    padding: 7px 10px;
    text-align: center;
    white-space: nowrap;
}

.campaign-delivery-panel.immediate em {
    border-color: #a7d9bd;
    background: #ecfdf5;
    color: #07543a;
}

.campaign-builder,
.campaign-history {
    background: #ffffff;
}

.campaign-hero {
    background: linear-gradient(135deg, #ffffff 0%, #f4f8fb 52%, #edf7f1 100%);
}

.readiness-card.blocked {
    border-color: #fde68a;
    background: #fffbeb;
}

.campaign-mode-toggle button span,
.campaign-submit span,
.campaign-actions span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.campaign-submit {
    min-height: 50px;
    font-size: 0.95rem;
}

.campaign-review-panel {
    display: grid;
    grid-template-columns: minmax(0, 1.08fr) minmax(250px, 0.92fr);
    gap: 14px;
    align-items: stretch;
}

.campaign-review-summary {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
}

.campaign-review-summary article,
.campaign-launch-checklist {
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #ffffff;
}

.campaign-review-summary article {
    display: grid;
    gap: 5px;
    min-height: 94px;
    padding: 12px;
}

.campaign-review-summary span,
.campaign-review-summary small {
    color: #64748b;
    font-weight: 750;
}

.campaign-review-summary span {
    font-size: 0.76rem;
    font-weight: 850;
    text-transform: uppercase;
}

.campaign-review-summary strong {
    color: #0f172a;
    font-size: 1rem;
    font-weight: 900;
    line-height: 1.25;
    overflow-wrap: anywhere;
}

.campaign-review-summary small {
    font-size: 0.8rem;
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.campaign-launch-checklist {
    align-content: start;
    padding: 14px;
}

@media (max-width: 1180px) {
    .campaign-review-panel,
    .campaign-review-summary {
        grid-template-columns: 1fr;
    }
}

.campaign-row-top {
    align-items: flex-start;
}

.campaign-row h3 {
    overflow-wrap: anywhere;
}

.campaign-recipient-row {
    grid-template-columns: minmax(140px, 1fr) 96px minmax(130px, 0.72fr);
    align-items: center;
}

.campaign-recipient-row em {
    grid-column: 1 / -1;
    border-left: 3px solid #f43f5e;
    background: #fff1f2;
    color: #9f1239;
    padding: 7px 9px;
}

/* Campaign workspace refresh. */
.campaign-builder,
.campaign-history {
    border-color: #c8d5e3;
    box-shadow: 0 18px 46px rgba(15, 23, 42, 0.07);
}

.campaign-builder {
    gap: 18px;
    padding: 20px;
}

.campaign-history {
    padding: 18px;
}

.campaign-hero {
    min-height: 142px;
    padding: 22px;
    border-color: #1d3f47;
    background:
        linear-gradient(135deg, #102033 0%, #143b39 56%, #f8fbfd 56%, #ffffff 100%);
}

.campaign-hero > div:first-child {
    max-width: 560px;
}

.campaign-hero .eyebrow.inline {
    color: #bbf7d0;
}

.campaign-hero h2,
.campaign-hero > div:first-child > p:not(.eyebrow) {
    color: #ffffff;
}

.campaign-hero h2 {
    margin-top: 2px;
    font-size: clamp(1.32rem, 1.9vw, 1.72rem);
}

.campaign-hero > div:first-child > p:not(.eyebrow) {
    color: #d7f3e4;
    font-weight: 650;
}

.readiness-card {
    align-self: stretch;
    min-width: 198px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    border-color: #d9e4ee;
    background: rgba(255, 255, 255, 0.96);
}

.readiness-card.ready {
    border-color: #a7d9bd;
    background: #f0fdf4;
}

.campaign-insights {
    gap: 12px;
}

.campaign-insights article {
    min-height: 78px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 13px 14px;
    border-color: #dbe5ef;
}

.campaign-delivery-panel,
.campaign-preview-panel,
.campaign-media-panel,
.campaign-source-panel {
    border-color: #d4dfeb;
    background: linear-gradient(180deg, #ffffff 0%, #f8fbfd 100%);
}

.campaign-preview-panel {
    padding: 16px;
}

.campaign-schedule-facts {
    align-self: stretch;
}

.campaign-schedule-facts p {
    min-height: 42px;
    padding: 10px 11px;
}

.campaign-audience-tools {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 12px;
    align-items: start;
}

.campaign-source-panel {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
    border: 1px solid #d4dfeb;
    border-radius: 8px;
}

.campaign-source-panel .campaign-import-zone,
.campaign-source-panel .campaign-range-panel,
.campaign-source-panel .campaign-import-preview {
    margin: 0;
}

.campaign-source-head {
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    min-height: 58px;
}

.campaign-source-head > .app-icon {
    width: 38px;
    height: 38px;
    padding: 8px;
    border-radius: 8px;
    background: #e8f5ee;
    color: #107a4b;
}

.campaign-source-head span {
    min-width: 0;
}

.campaign-source-head strong,
.campaign-source-head small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.campaign-source-head strong {
    color: #111827;
    font-size: 0.94rem;
    font-weight: 850;
}

.campaign-source-head small {
    margin-top: 3px;
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 650;
}

.manual-phone-input {
    min-height: 148px;
    resize: vertical;
    font-family: "Cascadia Mono", "Consolas", "SFMono-Regular", monospace;
    font-size: 0.88rem;
    line-height: 1.5;
}

.manual-audience-options {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
}

.manual-audience-options label {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 6px;
}

.manual-audience-options label > span,
.manual-audience-status {
    color: #64748b;
    font-size: 0.74rem;
    font-weight: 800;
    letter-spacing: 0;
    text-transform: uppercase;
}

.manual-audience-status {
    margin: 0;
    padding: 9px 10px;
    border: 1px solid #dbe5ef;
    border-radius: 8px;
    background: #f8fafc;
}

.manual-audience-status.success {
    border-color: #a7d9bd;
    background: #f0fdf4;
    color: #0f7047;
}

.manual-audience-status.warning {
    border-color: #fde68a;
    background: #fffbeb;
    color: #854d0e;
}

.manual-audience-preview .campaign-import-preview-list {
    max-height: 152px;
}

.campaign-import-preview-row {
    grid-template-columns: 46px minmax(128px, 0.42fr) minmax(0, 1fr);
}

.campaign-contact-list {
    max-height: 360px;
}

.campaign-contact-row {
    padding: 11px 12px;
}

.campaign-history-overview {
    background: linear-gradient(180deg, #f8fafc 0%, #eef6f2 100%);
}

.scheduled-campaigns-panel {
    gap: 16px;
}

.scheduled-campaigns-header {
    align-items: center;
}

.campaign-queue-overview {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
}

.campaign-queue-overview article {
    min-height: 88px;
    display: flex;
    min-width: 0;
    flex-direction: column;
    justify-content: space-between;
    padding: 12px;
    border: 1px solid #d7e2ee;
    border-left: 4px solid #64748b;
    border-radius: 8px;
    background: #ffffff;
}

.campaign-queue-overview article.primary {
    border-left-color: var(--crm-blue);
    background: linear-gradient(180deg, #ffffff 0%, #eff6ff 100%);
}

.campaign-queue-overview span,
.scheduled-card-timeline span,
.scheduled-card-metrics span,
.campaign-archive-block > summary span {
    color: #64748b;
    font-size: 0.74rem;
    font-weight: 850;
    letter-spacing: 0;
    text-transform: uppercase;
}

.campaign-queue-overview strong {
    display: block;
    margin-top: 6px;
    color: #0f172a;
    font-size: 1.25rem;
    font-weight: 900;
    line-height: 1.15;
    overflow-wrap: anywhere;
}

.campaign-queue-overview small {
    display: block;
    margin-top: 6px;
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 650;
    line-height: 1.3;
    overflow-wrap: anywhere;
}

.scheduled-campaign-list {
    display: grid;
    gap: 12px;
}

.scheduled-campaign-card {
    overflow: hidden;
    border: 1px solid #cbd8e6;
    border-left: 4px solid var(--crm-blue);
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 10px 26px rgba(15, 23, 42, 0.06);
}

.scheduled-campaign-card.running {
    border-left-color: #0f766e;
}

.scheduled-campaign-card.needs_retry {
    border-left-color: var(--crm-amber);
}

.scheduled-card-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 14px 12px;
}

.scheduled-card-main {
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr);
    gap: 12px;
    min-width: 0;
}

.scheduled-card-icon {
    display: inline-flex;
    width: 42px;
    height: 42px;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: #eef6ff;
    color: var(--crm-blue);
}

.scheduled-campaign-card.running .scheduled-card-icon {
    background: #e7f7ee;
    color: #0f766e;
}

.scheduled-card-copy {
    min-width: 0;
}

.scheduled-card-title-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
}

.scheduled-card-title-row h3 {
    min-width: 0;
    margin: 0;
    color: #0f172a;
    font-size: 1rem;
    font-weight: 900;
    line-height: 1.25;
    overflow-wrap: anywhere;
}

.scheduled-card-title-row .chip {
    flex: 0 0 auto;
}

.scheduled-card-copy p {
    margin: 5px 0 0;
    color: #52657b;
    font-size: 0.84rem;
    font-weight: 650;
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.scheduled-card-timeline {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    border-top: 1px solid var(--crm-border-soft);
}

.scheduled-card-timeline p {
    min-width: 0;
    margin: 0;
    padding: 12px 14px;
}

.scheduled-card-timeline p + p {
    border-left: 1px solid var(--crm-border-soft);
}

.scheduled-card-timeline strong,
.scheduled-card-timeline small {
    display: block;
    overflow-wrap: anywhere;
}

.scheduled-card-timeline strong {
    margin-top: 5px;
    color: #0f172a;
    font-size: 0.94rem;
    font-weight: 900;
    line-height: 1.25;
}

.scheduled-card-timeline small {
    margin-top: 4px;
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 650;
    line-height: 1.3;
}

.scheduled-campaign-card .campaign-progress {
    height: 8px;
    margin: 2px 14px 14px;
}

.scheduled-card-metrics {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0;
    margin: 0;
    border-top: 1px solid var(--crm-border-soft);
    border-bottom: 1px solid var(--crm-border-soft);
}

.scheduled-card-metrics p {
    min-width: 0;
    margin: 0;
    padding: 11px 12px;
    border: 0;
    border-left: 1px solid var(--crm-border-soft);
    border-radius: 0;
    background: #fbfcfe;
}

.scheduled-card-metrics p:first-child {
    border-left: 0;
}

.scheduled-card-metrics strong {
    display: block;
    margin-top: 4px;
    color: #111827;
    font-size: 1rem;
    font-weight: 900;
    line-height: 1.15;
}

.scheduled-card-actions {
    margin: 0;
    padding: 12px 14px;
    background: #ffffff;
}

.scheduled-empty {
    display: flex;
    min-height: 190px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
}

.scheduled-empty .app-icon {
    width: 34px;
    height: 34px;
    color: var(--crm-blue);
}

.scheduled-empty strong,
.scheduled-empty small {
    display: block;
}

.scheduled-empty strong {
    color: #0f172a;
    font-size: 0.96rem;
    font-weight: 900;
}

.scheduled-empty small,
.campaign-archive-block > summary small {
    color: #64748b;
    font-size: 0.8rem;
    font-weight: 650;
    line-height: 1.35;
}

.campaign-archive-block {
    margin-top: 2px;
    padding-top: 12px;
    border-top: 1px solid var(--crm-border-soft);
}

.campaign-archive-block > summary {
    display: flex;
    cursor: pointer;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    list-style: none;
}

.campaign-archive-block > summary::-webkit-details-marker {
    display: none;
}

.campaign-archive-block > summary small {
    text-align: right;
}

.campaign-history-list.archive {
    margin-top: 12px;
}

.campaign-history-list.archive .campaign-row {
    box-shadow: none;
}

.campaign-archive-empty {
    border-top: 1px solid var(--crm-border-soft);
    padding-top: 12px;
    color: #64748b;
    font-size: 0.82rem;
    font-weight: 750;
}

@media (max-width: 1100px) {
    .limit-health-strip,
    .limits-panel .limit-overview-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .limit-parameter-sections {
        grid-template-columns: 1fr;
    }

    .campaign-audience-tools {
        grid-template-columns: 1fr;
    }

    .campaign-queue-overview {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 640px) {
    .limit-health-strip,
    .limits-panel .limit-overview-grid {
        grid-template-columns: 1fr;
    }

    .parameter-row {
        grid-template-columns: 1fr;
        gap: 4px;
    }

    .parameter-row strong {
        text-align: left;
    }

    .campaign-import-zone,
    .campaign-range-panel,
    .campaign-import-preview-row,
    .campaign-source-head,
    .manual-audience-options,
    .campaign-delivery-panel {
        grid-template-columns: 1fr;
    }

    .campaign-import-zone > .icon-btn {
        justify-self: start;
    }

    .campaign-source-head > .icon-btn,
    .campaign-source-head > .app-icon {
        justify-self: start;
    }

    .campaign-delivery-panel > .app-icon,
    .campaign-delivery-panel em {
        justify-self: start;
    }

    .campaign-queue-overview,
    .scheduled-card-timeline {
        grid-template-columns: 1fr;
    }

    .scheduled-card-timeline p + p {
        border-top: 1px solid var(--crm-border-soft);
        border-left: 0;
    }

    .scheduled-card-header,
    .scheduled-card-title-row,
    .campaign-archive-block > summary {
        flex-direction: column;
    }

    .scheduled-card-metrics {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .scheduled-card-metrics p:nth-child(odd) {
        border-left: 0;
    }

    .scheduled-card-metrics p:nth-child(n + 3) {
        border-top: 1px solid var(--crm-border-soft);
    }

    .campaign-archive-block > summary {
        align-items: flex-start;
    }

    .campaign-archive-block > summary small {
        text-align: left;
    }

    .campaign-row-controls {
        width: 100%;
        justify-content: space-between;
    }
}

/* Professional campaign tab redesign. */
.campaign-workspace {
    grid-template-columns: minmax(610px, 1.18fr) minmax(360px, 0.82fr);
    gap: 22px;
    align-items: start;
    padding: 20px;
    border-color: #cbd8e6;
    background:
        linear-gradient(180deg, #f8fafc 0%, #eef3f8 100%);
}

.campaign-control-panel,
.campaign-queue-panel {
    overflow: hidden;
    border: 1px solid #cbd8e6;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 18px 42px rgba(15, 23, 42, 0.08);
}

.campaign-control-panel {
    gap: 0;
    padding: 0;
}

.campaign-control-panel .campaign-hero {
    margin: 18px 18px 16px;
}

.campaign-control-panel > .campaign-insights,
.campaign-control-panel > .warning-list {
    margin: 0 18px 16px;
}

.campaign-hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(218px, 0.34fr);
    gap: 18px;
    align-items: stretch;
    min-height: 0;
    padding: 20px;
    border: 1px solid #cfe0ed;
    border-radius: 8px;
    background:
        linear-gradient(135deg, #ffffff 0%, #eef7f2 48%, #eef5ff 100%);
}

.campaign-hero-copy {
    min-width: 0;
}

.campaign-hero .eyebrow.inline {
    color: #0f7a4d;
}

.campaign-hero h2 {
    margin: 2px 0 0;
    color: #0f172a;
    font-size: 1.58rem;
    font-weight: 900;
    line-height: 1.14;
}

.campaign-hero > .campaign-hero-copy > p:not(.eyebrow) {
    max-width: 660px;
    margin: 8px 0 0;
    color: #40546b;
    font-size: 0.94rem;
    font-weight: 650;
    line-height: 1.5;
}

.campaign-hero > div.campaign-hero-copy:first-child > p:not(.eyebrow) {
    color: #40546b;
}

.campaign-hero-metrics {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
}

.campaign-hero-metrics span {
    display: inline-flex;
    min-width: 0;
    min-height: 34px;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border: 1px solid #cbd8e6;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.78);
    color: #475569;
    font-size: 0.8rem;
    font-weight: 800;
    line-height: 1.2;
}

.campaign-hero-metrics strong {
    color: #0f172a;
    font-size: 0.98rem;
    font-weight: 900;
}

.readiness-card {
    min-width: 0;
    padding: 16px;
    border: 1px solid #cbd8e6;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.9);
    box-shadow: none;
}

.readiness-card.ready {
    border-color: #9ed7b8;
    background: #f0fdf4;
}

.readiness-card.blocked {
    border-color: #f4d17f;
    background: #fffbeb;
}

.readiness-icon {
    display: inline-flex;
    width: 34px;
    height: 34px;
    align-items: center;
    justify-content: center;
    margin-bottom: 12px;
    border-radius: 8px;
    background: #fff7ed;
    color: #b45309;
}

.readiness-card.ready .readiness-icon {
    background: #dcfce7;
    color: #0f7a4d;
}

.readiness-card > span:not(.readiness-icon),
.campaign-insights span,
.campaign-section-head p,
.campaign-saved-contact-head span,
.campaign-saved-contact-head small,
.campaign-schedule-facts span,
.campaign-queue-overview span,
.scheduled-card-timeline span,
.scheduled-card-metrics span {
    letter-spacing: 0;
}

.readiness-card strong {
    display: block;
    margin-top: 4px;
    color: #0f172a;
    font-size: 1.12rem;
    font-weight: 900;
    line-height: 1.2;
    overflow-wrap: anywhere;
}

.readiness-card small {
    display: block;
    margin-top: 6px;
    color: #52657b;
    font-size: 0.82rem;
    font-weight: 650;
    line-height: 1.42;
}

.campaign-insights {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
}

.campaign-insights article {
    min-height: 82px;
    padding: 14px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 8px 18px rgba(15, 23, 42, 0.04);
}

.campaign-insights article.success {
    border-color: #b9dec9;
    background: linear-gradient(180deg, #ffffff 0%, #f0fdf4 100%);
}

.campaign-insights article.warning {
    border-color: #f4d17f;
    background: linear-gradient(180deg, #ffffff 0%, #fff7ed 100%);
}

.campaign-insights article.danger {
    border-color: #fecdd3;
    background: linear-gradient(180deg, #ffffff 0%, #fff1f2 100%);
}

.campaign-insights strong {
    font-size: 1.36rem;
}

.campaign-workflow-section {
    display: grid;
    gap: 14px;
    margin: 0 18px 16px;
    padding: 16px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #fbfdff;
}

.campaign-section-head {
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr);
    gap: 12px;
    align-items: center;
    padding-bottom: 12px;
    border-bottom: 1px solid #e5ebf2;
}

.campaign-section-head-actions {
    grid-template-columns: 36px minmax(0, 1fr) auto;
}

.campaign-section-index {
    display: inline-flex;
    width: 36px;
    height: 36px;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: #102033;
    color: #ffffff;
    font-size: 0.78rem;
    font-weight: 900;
}

.campaign-section-head h3,
.campaign-section-head p {
    margin: 0;
}

.campaign-section-head h3 {
    color: #0f172a;
    font-size: 1rem;
    font-weight: 900;
    line-height: 1.25;
}

.campaign-section-head p {
    margin-top: 3px;
    color: #64748b;
    font-size: 0.82rem;
    font-weight: 650;
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.campaign-section-head-actions .row-actions {
    flex-wrap: wrap;
    justify-content: flex-end;
}

.campaign-workspace .text-btn {
    min-height: 34px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border: 1px solid #cbd8e6;
    background: #ffffff;
    color: #1f5fbf;
    font-size: 0.8rem;
    font-weight: 850;
}

.campaign-delivery-panel {
    min-height: 76px;
    grid-template-columns: 42px minmax(0, 1fr);
    padding: 13px 14px;
    border: 1px solid #cbd8e6;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 8px 18px rgba(15, 23, 42, 0.04);
}

.campaign-delivery-panel.immediate {
    border-color: #a7d9bd;
    background: #f7fef9;
}

.campaign-delivery-panel > .app-icon {
    width: 42px;
    height: 42px;
    padding: 10px;
    border-radius: 8px;
    background: #eff6ff;
    color: #1f5fbf;
}

.campaign-delivery-panel.immediate > .app-icon {
    background: #dcfce7;
    color: #0f7a4d;
}

.campaign-delivery-panel strong {
    font-size: 0.96rem;
    font-weight: 900;
}

.campaign-delivery-panel small {
    color: #52657b;
    font-size: 0.82rem;
    font-weight: 650;
}

.campaign-delivery-panel em {
    min-width: 96px;
    grid-column: 2;
    justify-self: start;
    border-color: #cbd8e6;
    background: #f8fafc;
    color: #334155;
    font-size: 0.76rem;
}

.campaign-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
}

.campaign-fields label,
.manual-audience-options label {
    gap: 7px;
}

.campaign-fields input,
.campaign-fields select,
.campaign-fields textarea,
.campaign-contact-picker input,
.manual-phone-input,
.manual-audience-options select {
    min-height: 42px;
    border-color: #c9d6e3;
    background: #ffffff;
    font-size: 0.92rem;
}

.campaign-fields textarea,
.manual-phone-input {
    line-height: 1.48;
}

.campaign-mode-toggle {
    gap: 8px;
}

.campaign-mode-toggle button {
    min-height: 44px;
    border-color: #cbd8e6;
    background: #ffffff;
    color: #334155;
}

.campaign-mode-toggle button.active {
    border-color: #0f7a4d;
    background: #e9f8ef;
    color: #07543a;
    box-shadow: inset 0 0 0 1px rgba(15, 122, 77, 0.14);
}

.campaign-media-panel,
.campaign-preview-panel,
.campaign-source-panel,
.campaign-contact-picker {
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #ffffff;
}

.campaign-media-panel {
    padding: 14px;
}

.campaign-media-empty,
.campaign-media-row {
    border-radius: 8px;
}

.campaign-preview-panel {
    grid-template-columns: minmax(0, 1.08fr) minmax(230px, 0.92fr);
    gap: 14px;
    padding: 14px;
}

.campaign-preview-copy {
    min-width: 0;
}

.campaign-preview-panel > div > span {
    color: #64748b;
    font-size: 0.76rem;
    font-weight: 850;
    letter-spacing: 0;
    text-transform: uppercase;
}

.whatsapp-preview-bubble {
    min-height: 88px;
    border-color: rgba(15, 122, 77, 0.22);
    background:
        linear-gradient(180deg, #f0fdf4 0%, #e6f8ee 100%);
    color: #102033;
    font-size: 0.91rem;
    font-weight: 600;
    line-height: 1.55;
    box-shadow: none;
}

.campaign-schedule-facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-self: stretch;
}

.campaign-schedule-facts p {
    min-height: 66px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 5px;
    padding: 11px;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #f8fafc;
}

.campaign-schedule-facts strong {
    color: #0f172a;
    font-size: 0.94rem;
    font-weight: 900;
    line-height: 1.25;
    text-align: left;
    overflow-wrap: anywhere;
}

.campaign-audience-tools {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
}

.campaign-source-panel {
    min-width: 0;
    padding: 14px;
    gap: 12px;
}

.campaign-source-head {
    grid-template-columns: 38px minmax(0, 1fr) auto;
    min-height: 46px;
}

.campaign-source-head > .app-icon {
    width: 38px;
    height: 38px;
    background: #e9f8ef;
    color: #0f7a4d;
}

.campaign-source-head strong {
    color: #0f172a;
    font-size: 0.93rem;
    font-weight: 900;
    white-space: normal;
    overflow-wrap: anywhere;
}

.campaign-source-head small {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 650;
    white-space: normal;
    overflow-wrap: anywhere;
}

.campaign-import-zone {
    min-height: 76px;
    margin: 0;
    border-color: #9db3c8;
    background: #f8fafc;
}

.campaign-import-zone strong,
.campaign-import-zone small {
    white-space: normal;
    overflow-wrap: anywhere;
}

.campaign-import-zone.loaded,
.campaign-import-zone.dragging,
.campaign-import-zone:hover,
.campaign-import-zone:focus-visible {
    border-color: #0f7a4d;
    background: #f0fdf4;
}

.campaign-range-panel {
    margin: 0;
    background: #fbfdff;
}

.campaign-range-count {
    border-color: #bfdbfe;
    background: #eff6ff;
}

.manual-phone-input {
    min-height: 142px;
}

.manual-audience-options {
    grid-template-columns: minmax(0, 1fr);
}

.manual-audience-status {
    border-color: #d7e2ee;
    background: #f8fafc;
    color: #64748b;
    line-height: 1.35;
}

.campaign-import-preview {
    margin: 0;
    border-color: #d7e2ee;
    border-radius: 8px;
}

.campaign-contact-picker {
    display: grid;
    gap: 10px;
    padding: 14px;
}

.campaign-saved-contact-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.campaign-saved-contact-head span {
    color: #0f172a;
    font-size: 0.9rem;
    font-weight: 900;
}

.campaign-saved-contact-head small {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 750;
}

.campaign-contact-list {
    max-height: 330px;
    border-color: #d7e2ee;
    border-radius: 8px;
}

.campaign-contact-row {
    grid-template-columns: 20px minmax(0, 1fr) auto;
    min-height: 58px;
    gap: 10px;
    padding: 10px 12px;
    background: #ffffff;
}

.campaign-contact-row input {
    accent-color: #0f7a4d;
}

.campaign-contact-row strong {
    font-size: 0.9rem;
    font-weight: 850;
}

.campaign-contact-row small {
    font-size: 0.8rem;
}

.recipient-meta {
    min-width: 0;
}

.campaign-submit-wrap {
    padding: 14px 18px 18px;
    border-top: 1px solid #e5ebf2;
    background: #ffffff;
}

.campaign-submit-wrap small {
    display: block;
    margin-top: 8px;
    color: #64748b;
    font-size: 0.8rem;
    font-weight: 700;
    line-height: 1.35;
    text-align: center;
}

.campaign-submit {
    min-height: 52px;
    border-radius: 8px;
    font-size: 0.96rem;
}

.campaign-queue-panel {
    position: sticky;
    top: 18px;
    max-height: calc(100vh - 84px);
    gap: 0;
    padding: 0;
    overflow: auto;
}

.scheduled-campaigns-header {
    margin: 0;
    padding: 18px;
    border-bottom: 1px solid #e5ebf2;
    background: #ffffff;
}

.scheduled-campaigns-header h2 {
    margin: 2px 0 0;
    color: #0f172a;
    font-size: 1.18rem;
    font-weight: 900;
}

.scheduled-campaigns-header p:not(.eyebrow) {
    margin: 5px 0 0;
    color: #64748b;
    font-size: 0.86rem;
    font-weight: 650;
}

.campaign-queue-overview {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    padding: 16px;
    border-bottom: 1px solid #e5ebf2;
    background: #fbfdff;
}

.campaign-queue-overview article {
    min-height: 92px;
    padding: 13px;
    border: 1px solid #d7e2ee;
    border-left: 4px solid #64748b;
    border-radius: 8px;
    background: #ffffff;
}

.campaign-queue-overview article.primary {
    border-left-color: #1f5fbf;
    background: linear-gradient(180deg, #ffffff 0%, #eff6ff 100%);
}

.campaign-queue-overview strong {
    color: #0f172a;
    font-size: 1.26rem;
    font-weight: 900;
}

.campaign-queue-overview small {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 650;
}

.scheduled-campaign-list {
    gap: 12px;
    padding: 16px;
}

.scheduled-campaign-card {
    border-color: #cbd8e6;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 10px 24px rgba(15, 23, 42, 0.06);
}

.scheduled-card-header {
    padding: 14px;
}

.scheduled-card-main {
    grid-template-columns: 42px minmax(0, 1fr);
}

.scheduled-card-title-row h3 {
    font-size: 0.98rem;
    font-weight: 900;
}

.scheduled-card-copy p {
    color: #52657b;
    font-size: 0.82rem;
}

.scheduled-card-timeline strong,
.scheduled-card-metrics strong {
    color: #0f172a;
    font-weight: 900;
}

.scheduled-card-actions {
    justify-content: flex-end;
    padding: 12px 14px;
}

.scheduled-empty {
    margin: 16px;
    border: 1px dashed #cbd8e6;
    border-radius: 8px;
    background: #fbfdff;
}

.campaign-archive-block {
    margin: 0;
    padding: 16px;
    border-top: 1px solid #e5ebf2;
    background: #fbfdff;
}

.campaign-history-list.archive .campaign-row {
    border-color: #d7e2ee;
    box-shadow: none;
}

.campaign-row {
    border-color: #d7e2ee;
    border-radius: 8px;
}

.campaign-recipient-row {
    grid-template-columns: minmax(140px, 1fr) 96px minmax(128px, 0.72fr);
}

@media (max-width: 1180px) {
    .campaign-workspace {
        grid-template-columns: 1fr;
    }

    .campaign-queue-panel {
        position: static;
        max-height: none;
    }
}

@media (max-width: 760px) {
    .campaign-workspace {
        padding: 12px;
        gap: 14px;
    }

    .campaign-control-panel .campaign-hero,
    .campaign-control-panel > .campaign-insights,
    .campaign-control-panel > .warning-list,
    .campaign-workflow-section {
        margin-right: 12px;
        margin-left: 12px;
    }

    .campaign-hero {
        grid-template-columns: 1fr;
        padding: 16px;
    }

    .campaign-hero h2 {
        font-size: 1.34rem;
    }

    .campaign-hero-metrics span {
        flex: 1 1 120px;
    }

    .campaign-insights,
    .campaign-schedule-facts,
    .campaign-queue-overview {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .campaign-section-head-actions {
        grid-template-columns: 36px minmax(0, 1fr);
    }

    .campaign-section-head-actions .row-actions {
        grid-column: 1 / -1;
        justify-content: flex-start;
    }

    .campaign-fields,
    .campaign-preview-panel,
    .campaign-audience-tools {
        grid-template-columns: 1fr;
    }

    .campaign-workspace .span-2 {
        grid-column: span 1;
    }
}

@media (max-width: 640px) {
    .campaign-insights,
    .campaign-schedule-facts,
    .campaign-queue-overview,
    .scheduled-card-metrics,
    .scheduled-card-timeline {
        grid-template-columns: 1fr;
    }

    .campaign-workflow-section {
        padding: 14px;
    }

    .campaign-delivery-panel {
        grid-template-columns: 42px minmax(0, 1fr);
    }

    .campaign-delivery-panel em {
        grid-column: 1 / -1;
        justify-self: start;
    }

    .campaign-contact-row {
        grid-template-columns: 20px minmax(0, 1fr);
    }

    .recipient-meta {
        grid-column: 2;
        justify-content: flex-start;
    }

    .scheduled-card-header,
    .scheduled-card-title-row {
        align-items: stretch;
    }

    .scheduled-card-metrics p {
        border-left: 0;
        border-top: 1px solid var(--crm-border-soft);
    }

    .scheduled-card-metrics p:first-child {
        border-top: 0;
    }

    .campaign-recipient-row {
        grid-template-columns: 1fr;
    }
}

/* Campaign queue right-panel polish. */
.campaign-queue-panel {
    border-color: #c7d4e3;
    background: #f6f9fc;
    box-shadow: 0 18px 46px rgba(15, 23, 42, 0.1);
}

.scheduled-campaigns-header {
    position: sticky;
    top: 0;
    z-index: 3;
    align-items: flex-start;
    padding: 18px 18px 16px;
    background:
        linear-gradient(180deg, #ffffff 0%, #f7fbff 100%);
    box-shadow: 0 1px 0 #e5ebf2;
}

.scheduled-header-copy {
    min-width: 0;
}

.scheduled-header-copy h2,
.scheduled-header-copy p {
    overflow-wrap: anywhere;
}

.scheduled-header-actions {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
}

.queue-health-pill {
    display: inline-flex;
    min-height: 34px;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border: 1px solid #cfd9e5;
    border-radius: 8px;
    background: #ffffff;
    color: #475569;
    font-size: 0.78rem;
    font-weight: 900;
    line-height: 1;
}

.queue-health-pill strong {
    color: inherit;
    font-size: 0.78rem;
    font-weight: 900;
}

.queue-health-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #94a3b8;
    box-shadow: 0 0 0 3px rgba(148, 163, 184, 0.16);
}

.queue-health-pill.active {
    border-color: #b8dec8;
    background: #f0fdf4;
    color: #0f7a4d;
}

.queue-health-pill.active .queue-health-dot {
    background: #16a34a;
    box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.16);
}

.campaign-queue-overview {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    padding: 16px;
    background: #f6f9fc;
}

.campaign-queue-overview article {
    position: relative;
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr);
    column-gap: 12px;
    row-gap: 3px;
    align-items: center;
    min-height: 116px;
    padding: 16px 14px;
    border: 1px solid #cfdae7;
    border-top: 4px solid #94a3b8;
    border-left-width: 1px;
    background: #ffffff;
    box-shadow: 0 10px 24px rgba(15, 23, 42, 0.055);
}

.campaign-queue-overview article.primary {
    border-top-color: var(--crm-blue);
    border-left-color: #d7e2ee;
    background: linear-gradient(180deg, #ffffff 0%, #f2f7ff 100%);
}

.campaign-queue-overview article:nth-child(2) {
    border-top-color: var(--crm-green);
}

.campaign-queue-overview article:nth-child(3) {
    grid-column: 1 / -1;
    min-height: 96px;
    padding: 15px 16px;
    border-top-color: #64748b;
}

.campaign-queue-overview .queue-stat-icon {
    grid-row: 1 / span 3;
    display: inline-flex;
    width: 42px;
    height: 42px;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: #eff6ff;
    color: var(--crm-blue);
    font-size: 1rem;
    font-weight: 900;
    text-transform: none;
}

.campaign-queue-overview article:nth-child(2) .queue-stat-icon {
    background: #e9f8ef;
    color: var(--crm-green);
}

.campaign-queue-overview article:nth-child(3) .queue-stat-icon {
    background: #f1f5f9;
    color: #475569;
}

.campaign-queue-overview .queue-stat-label {
    align-self: end;
    min-width: 0;
    color: #5b6c83;
    font-size: 0.72rem;
    font-weight: 850;
    line-height: 1.2;
}

.campaign-queue-overview strong,
.campaign-queue-overview small {
    grid-column: 2;
    min-width: 0;
    overflow-wrap: break-word;
    word-break: normal;
}

.campaign-queue-overview strong {
    margin-top: 0;
    color: #020617;
    font-size: 1.28rem;
    font-weight: 900;
    line-height: 1.12;
}

.campaign-queue-overview small {
    margin-top: 0;
    color: #607087;
    font-size: 0.8rem;
    font-weight: 700;
    line-height: 1.32;
}

.campaign-queue-overview article:nth-child(3) strong {
    font-size: 1.18rem;
    line-height: 1.16;
}

.scheduled-campaign-list {
    gap: 14px;
    padding: 16px;
}

.scheduled-campaign-card {
    position: relative;
    overflow: hidden;
    border: 1px solid #cfd9e5;
    border-left-width: 1px;
    background:
        linear-gradient(180deg, #ffffff 0%, #fbfdff 100%);
    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.07);
}

.scheduled-campaign-card::before {
    content: "";
    position: absolute;
    inset: 0 auto 0 0;
    width: 4px;
    background: var(--crm-blue);
}

.scheduled-campaign-card.running::before {
    background: var(--crm-green);
}

.scheduled-campaign-card.needs_retry::before,
.scheduled-campaign-card.completed_with_errors::before {
    background: var(--crm-amber);
}

.scheduled-campaign-card.canceled::before {
    background: var(--crm-red);
}

.scheduled-card-header {
    padding: 15px 15px 13px 18px;
    background:
        linear-gradient(180deg, #ffffff 0%, #f8fbfe 100%);
}

.scheduled-card-main {
    grid-template-columns: 40px minmax(0, 1fr);
    gap: 11px;
}

.scheduled-card-icon {
    width: 40px;
    height: 40px;
    border: 1px solid #cfe0ed;
    background: #eef6ff;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.72);
}

.scheduled-card-title-row {
    min-width: 0;
}

.scheduled-card-title-row h3 {
    max-width: 100%;
    font-size: 1rem;
    line-height: 1.22;
}

.scheduled-card-subline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 7px 9px;
    margin-top: 7px;
}

.scheduled-card-subline p {
    flex: 1 1 170px;
    min-width: 0;
    margin: 0;
    color: #52657b;
    font-size: 0.82rem;
    font-weight: 650;
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.campaign-delivery-reason {
    flex: 1 0 100%;
    margin: 0;
    color: #475569;
    font-size: 0.78rem;
    font-weight: 750;
    line-height: 1.4;
    overflow-wrap: anywhere;
}

.scheduled-card-subline .chip {
    flex: 0 0 auto;
}

.scheduled-card-timeline {
    margin: 0 15px 12px 18px;
    overflow: hidden;
    border: 1px solid #e0e7ef;
    border-radius: 8px;
    background: #ffffff;
}

.scheduled-card-timeline p {
    padding: 12px 13px;
    background: #fbfdff;
}

.scheduled-card-timeline p + p {
    border-left-color: #e0e7ef;
}

.scheduled-card-progress-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin: 0 15px 6px 18px;
    color: #64748b;
    font-size: 0.76rem;
    font-weight: 850;
    line-height: 1.2;
}

.scheduled-card-progress-head span {
    text-transform: uppercase;
}

.scheduled-card-progress-head strong {
    color: #0f172a;
    font-size: 0.82rem;
    font-weight: 900;
}

.scheduled-campaign-card .campaign-progress {
    height: 9px;
    margin: 0 15px 14px 18px;
    border: 1px solid #dce5ee;
    background: #edf2f7;
}

.scheduled-campaign-card .campaign-progress span {
    background: linear-gradient(90deg, var(--crm-green) 0%, var(--crm-blue) 100%);
}

.scheduled-campaign-card.needs_retry .campaign-progress span,
.scheduled-campaign-card.completed_with_errors .campaign-progress span {
    background: linear-gradient(90deg, var(--crm-amber) 0%, #dc2626 100%);
}

.scheduled-card-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0;
    margin: 0 15px 14px 18px;
    overflow: hidden;
    border: 1px solid #e0e7ef;
    border-radius: 8px;
    background: #ffffff;
}

.scheduled-card-metrics p {
    min-height: 66px;
    padding: 10px 12px;
    border-left: 0;
    border-top: 1px solid #e0e7ef;
    background: #ffffff;
}

.scheduled-card-metrics p:nth-child(-n + 2) {
    border-top: 0;
}

.scheduled-card-metrics p:nth-child(even) {
    border-left: 1px solid #e0e7ef;
}

.scheduled-card-metrics p:nth-child(2) strong {
    color: var(--crm-green);
}

.scheduled-card-metrics p:nth-child(4) strong {
    color: var(--crm-red);
}

.scheduled-card-actions {
    justify-content: flex-end;
    padding: 13px 15px 15px 18px;
    border-top: 1px solid #e5ebf2;
    background: #fbfdff;
}

.scheduled-card-actions .action-btn {
    min-height: 38px;
    border-radius: 8px;
}

.scheduled-campaign-card .campaign-recipients {
    margin: 0;
    padding: 0;
    border-top: 1px solid #e5ebf2;
    background: #ffffff;
}

.scheduled-campaign-card .campaign-recipients summary {
    display: flex;
    min-height: 44px;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 15px 12px 18px;
    color: #334155;
    font-size: 0.84rem;
    font-weight: 900;
}

.scheduled-campaign-card .campaign-recipients summary small {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 650;
    line-height: 1.3;
    text-align: right;
    overflow-wrap: anywhere;
}

.scheduled-campaign-card .campaign-recipient-row {
    margin: 0 15px 0 18px;
    padding: 9px 0;
}

.campaign-archive-block {
    margin: 0;
    padding: 16px;
    border-top: 1px solid #e5ebf2;
    background: #f6f9fc;
}

.campaign-archive-block > summary {
    min-height: 56px;
    padding: 12px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #ffffff;
}

.campaign-archive-summary-copy {
    display: grid;
    min-width: 0;
    gap: 3px;
}

.campaign-archive-summary-copy strong {
    color: #0f172a;
    font-size: 0.9rem;
    font-weight: 900;
    line-height: 1.2;
}

.campaign-archive-summary-copy small {
    text-align: left;
    overflow-wrap: anywhere;
}

.campaign-archive-block > summary em {
    display: inline-flex;
    min-width: 34px;
    height: 34px;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: #eef2f7;
    color: #334155;
    font-size: 0.86rem;
    font-style: normal;
    font-weight: 900;
}

.campaign-history-list.archive {
    display: grid;
    gap: 10px;
}

.campaign-history-list.archive .campaign-row {
    border-color: #d7e2ee;
    border-left: 3px solid #94a3b8;
    background: #ffffff;
}

.campaign-history-list.archive .campaign-row.completed {
    border-left-color: var(--crm-green);
}

.campaign-history-list.archive .campaign-row.completed_with_errors,
.campaign-history-list.archive .campaign-row.needs_retry {
    border-left-color: var(--crm-amber);
}

.campaign-history-list.archive .campaign-row.canceled {
    border-left-color: var(--crm-red);
}

@media (max-width: 760px) {
    .scheduled-campaigns-header,
    .scheduled-header-actions {
        align-items: stretch;
    }

    .scheduled-header-actions {
        width: 100%;
        justify-content: space-between;
    }

    .campaign-queue-overview {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
        padding: 12px;
    }
}

@media (max-width: 640px) {
    .campaign-queue-overview,
    .scheduled-card-timeline,
    .scheduled-card-metrics {
        grid-template-columns: 1fr;
    }

    .scheduled-card-timeline p + p,
    .scheduled-card-metrics p:nth-child(even) {
        border-left: 0;
    }

    .campaign-queue-overview article {
        min-height: 94px;
    }

    .scheduled-card-metrics p:nth-child(2) {
        border-top: 1px solid #e0e7ef;
    }

    .scheduled-card-header {
        gap: 10px;
    }

    .scheduled-card-main {
        grid-template-columns: 38px minmax(0, 1fr);
    }

    .scheduled-card-icon {
        width: 38px;
        height: 38px;
    }

    .scheduled-card-actions {
        justify-content: stretch;
    }

    .scheduled-card-actions .action-btn {
        flex: 1 1 140px;
    }

    .scheduled-campaign-card .campaign-recipients summary {
        align-items: flex-start;
        flex-direction: column;
    }

    .scheduled-campaign-card .campaign-recipients summary small {
        text-align: left;
    }
}

/* Inbox workspace redesign: stable panes, cleaner thread surface, and scoped scroll areas. */
.inbox-layout {
    display: grid;
    grid-template-columns: minmax(330px, 390px) minmax(0, 1fr);
    align-items: stretch;
    gap: 16px;
}

.inbox-command-bar,
.quick-chat-card {
    grid-column: 1 / -1;
}

.inbox-command-bar {
    min-height: 74px;
    padding: 16px 18px;
    border-color: #ccd8e5;
    background: #ffffff;
}

.inbox-command-bar > div:first-child {
    min-width: 0;
}

.inbox-command-bar h2 {
    margin: 0;
    color: #0f172a;
    font-size: 1.22rem;
    line-height: 1.2;
}

.inbox-command-bar p {
    margin: 4px 0 0;
    color: #607086;
    font-size: 0.9rem;
}

.conversation-panel,
.chat-panel {
    height: clamp(660px, calc(100vh - 206px), 920px);
    min-height: 0;
    max-height: none;
    border-color: #ccd8e5;
    background: #ffffff;
    box-shadow: 0 16px 42px rgba(15, 23, 42, 0.07);
}

.conversation-panel {
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 0;
}

.conversation-panel .panel-heading {
    flex: 0 0 auto;
    padding: 14px 16px 12px;
    border-bottom: 1px solid #e3eaf2;
    background: #ffffff;
}

.conversation-panel .panel-heading h3 {
    margin: 0;
    color: #0f172a;
    font-size: 1rem;
    line-height: 1.15;
    font-weight: 780;
}

.conversation-panel .panel-heading p {
    margin: 3px 0 0;
    color: #64748b;
    font-size: 0.8rem;
}

.unread-counter {
    min-width: 32px;
    height: 32px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: #12804f;
    color: #ffffff;
    font-size: 0.9rem;
    font-weight: 850;
}

.filter-stack {
    flex: 0 0 auto;
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 12px;
    border-bottom: 1px solid #e3eaf2;
    background: #f7fafc;
}

.filter-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.filter-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.filter-stack input,
.filter-stack select {
    min-height: 36px;
    padding: 7px 10px;
    border-color: #ccd8e5;
    font-size: 0.84rem;
}

.filter-stack input[type="search"] {
    min-height: 38px;
    background: #ffffff;
}

.filter-stack .check-row {
    min-height: 24px;
    align-items: center;
    padding: 0;
    color: #58677c;
    font-size: 0.77rem;
    font-weight: 800;
}

.filter-actions .text-btn {
    min-height: 30px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    border: 1px solid #d8e2ee;
    background: #ffffff;
    font-size: 0.77rem;
}

.filter-actions .secondary-btn.active,
.new-chat-toggle.active {
    border-color: #0f172a;
    background: #0f172a;
    color: #ffffff;
}

.bulk-send-card {
    flex: 0 0 auto;
    display: grid;
    gap: 9px;
    margin: 0;
    padding: 11px 12px;
    border-bottom: 1px solid #e3eaf2;
    background: #fbfdff;
}

.bulk-send-head,
.bulk-send-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.bulk-send-head {
    align-items: flex-start;
    flex-wrap: wrap;
}

.bulk-send-card .check-row {
    min-width: 0;
    margin: 0;
    padding: 0;
    color: #243449;
}

.bulk-send-card .check-row > span {
    min-width: 0;
    display: grid;
    gap: 1px;
}

.bulk-send-card .check-row strong,
.bulk-send-card .check-row small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.bulk-send-card .check-row strong {
    color: #172033;
    font-size: 0.86rem;
    line-height: 1.15;
    font-weight: 850;
}

.bulk-send-card .check-row small {
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 750;
}

.bulk-send-tools {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    flex-wrap: wrap;
    margin-left: auto;
}

.bulk-send-card .text-btn {
    min-height: 30px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    border: 1px solid #d8e2ee;
    background: #ffffff;
    font-size: 0.77rem;
    white-space: nowrap;
}

.bulk-send-card textarea {
    min-height: 50px;
    max-height: 88px;
    resize: vertical;
    font-size: 0.84rem;
}

.bulk-media-list {
    display: grid;
    gap: 6px;
    max-height: 118px;
    overflow-y: auto;
    padding-right: 2px;
}

.bulk-media-row {
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr) 28px;
    gap: 8px;
    align-items: center;
    min-height: 40px;
    padding: 7px;
    border: 1px solid #dbe5ef;
    border-radius: 8px;
    background: #ffffff;
}

.bulk-media-row strong,
.bulk-media-row small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.bulk-media-row strong {
    color: #172033;
    font-size: 0.78rem;
    font-weight: 850;
}

.bulk-media-row small {
    margin-top: 1px;
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 750;
}

.bulk-media-row small.warning {
    color: #be123c;
}

.bulk-media-row .icon-btn {
    width: 28px;
    min-width: 28px;
    min-height: 28px;
    padding: 0;
}

.bulk-send-actions > span {
    min-width: 0;
    color: #64748b;
    font-size: 0.76rem;
    font-weight: 800;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.bulk-send-actions .primary-btn {
    min-height: 36px;
    padding: 7px 11px;
}

.conversation-list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-gutter: stable;
    padding: 10px;
    background: #f5f8fb;
}

.conversation-list .empty-state {
    min-height: 150px;
    margin: 0;
}

.conversation-list .conversation-row {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    align-items: stretch;
    gap: 8px;
    margin: 0 0 8px;
}

.conversation-list .conversation-row:last-child {
    margin-bottom: 0;
}

.conversation-select {
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid #dde6f0;
    border-radius: 8px;
    background: #ffffff;
    cursor: pointer;
}

.conversation-select input {
    width: 15px;
    height: 15px;
    min-height: 15px;
    padding: 0;
}

.conversation-list .conversation-row .conversation-item {
    width: 100%;
    min-height: 92px;
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    gap: 10px;
    margin: 0;
    padding: 10px 11px;
    border: 1px solid #dde6f0;
    border-radius: 8px;
    background: #ffffff;
    color: #0f172a;
    text-align: left;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
}

.conversation-list .conversation-item:hover {
    border-color: #b7c6d7;
    background: #fbfdff;
    box-shadow: 0 8px 18px rgba(15, 23, 42, 0.055);
}

.conversation-list .conversation-item.active {
    border-color: #6ee7b7;
    background: #ecfdf5;
    box-shadow: inset 4px 0 0 #12804f, 0 10px 20px rgba(18, 128, 79, 0.09);
}

.conversation-list .conversation-item.unread:not(.active) {
    border-color: #bfdbfe;
    box-shadow: inset 4px 0 0 #2563eb;
}

.conversation-row.selected .conversation-select,
.conversation-row.selected .conversation-item {
    border-color: #86efac;
    background: #f0fdf4;
}

.conversation-list .avatar {
    width: 40px;
    height: 40px;
    border-color: #b7d8f7;
    background: #eef6ff;
    color: #1d4ed8;
    font-size: 0.83rem;
}

.conversation-copy,
.conversation-top {
    min-width: 0;
}

.conversation-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.conversation-top strong,
.conversation-copy p {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.conversation-top strong {
    color: #0f172a;
    font-size: 0.94rem;
    font-weight: 820;
}

.conversation-top span {
    flex: 0 0 auto;
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 750;
}

.conversation-copy p {
    margin: 5px 0 0;
    color: #5f6f85;
    font-size: 0.82rem;
    line-height: 1.38;
}

.conversation-list .chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 8px;
}

.chat-panel {
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 0;
}

.chat-header {
    flex: 0 0 auto;
    min-height: 74px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 14px 16px;
    border-bottom: 1px solid #e3eaf2;
    background: #ffffff;
}

.chat-title {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 12px;
}

.chat-title h2 {
    margin: 0;
    color: #0f172a;
    font-size: 1.12rem;
    line-height: 1.2;
    font-weight: 820;
}

.chat-title p {
    margin: 4px 0 0;
    color: #607086;
    font-size: 0.84rem;
    overflow-wrap: anywhere;
}

.chat-title .avatar.large {
    width: 48px;
    height: 48px;
    flex: 0 0 48px;
    border-color: #b7d8f7;
    background: #eef6ff;
}

.header-actions {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
}

.chat-workbench {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(284px, 320px);
    background: #ffffff;
}

.chat-thread {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    border-right: 1px solid #e3eaf2;
    background: #f4f8fb;
}

.composer-warning {
    flex: 0 0 auto;
    margin: 12px 16px 0;
    border: 1px solid #fecdd3;
    border-radius: 8px;
    background: #fff1f2;
    color: #9f1239;
    padding: 10px 12px;
    font-size: 0.84rem;
    font-weight: 800;
}

.message-list {
    flex: 1 1 auto;
    min-height: 0;
    max-height: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
    overflow-y: auto;
    overscroll-behavior: contain;
    scroll-padding-bottom: 18px;
    padding: 22px;
    background:
        linear-gradient(135deg, rgba(203, 213, 225, 0.18) 25%, transparent 25%) 0 0 / 24px 24px,
        linear-gradient(135deg, transparent 75%, rgba(203, 213, 225, 0.16) 75%) 0 0 / 24px 24px,
        #f6f9fc;
}

.message-list .empty-state {
    margin: auto;
    width: min(420px, 100%);
}

.message-bubble {
    max-width: min(72%, 680px);
    align-self: flex-start;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #ffffff;
    color: #111827;
    padding: 10px 12px 8px;
    box-shadow: 0 8px 18px rgba(15, 23, 42, 0.06);
}

.message-bubble.outbound {
    align-self: flex-end;
    border-color: #a7f3d0;
    background: #dcfce7;
}

.message-bubble p {
    margin: 0;
    color: #111827;
    line-height: 1.48;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.message-meta {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
    color: #64748b;
    font-size: 0.72rem;
}

.delivery-reason {
    flex: 1 0 100%;
    color: #475569;
    font-size: 0.74rem;
    font-weight: 750;
    line-height: 1.35;
    text-align: right;
    overflow-wrap: anywhere;
}

.message-media {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 7px;
}

.message-media img,
.message-media video {
    width: min(360px, 100%);
    max-height: 260px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #eef2f7;
    object-fit: contain;
}

.message-media small {
    color: #64748b;
    font-size: 0.76rem;
    overflow-wrap: anywhere;
}

.media-download,
.media-unavailable {
    min-height: 58px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #f8fafc;
    color: #1e293b;
    text-decoration: none;
}

.media-download .app-icon,
.media-unavailable .app-icon {
    color: #12804f;
    font-size: 1.15rem;
}

.media-unavailable {
    color: #64748b;
}

.quick-replies {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: nowrap;
    gap: 8px;
    overflow-x: auto;
    overflow-y: hidden;
    margin: 0;
    padding: 10px 14px;
    border-top: 1px solid #e3eaf2;
    background: #ffffff;
}

.quick-replies button {
    flex: 0 0 auto;
    max-width: 360px;
    min-height: 36px;
    padding: 0 12px;
    border-color: #bfdbfe;
    background: #eef6ff;
    color: #1d5fbf;
    font-size: 0.86rem;
    line-height: 1.15;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.composer {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 122px;
    gap: 10px;
    align-items: stretch;
    margin: 0;
    padding: 12px 14px 14px;
    border-top: 1px solid #e3eaf2;
    background: #ffffff;
}

.composer-shell {
    position: relative;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.composer-shell textarea {
    min-height: 58px;
    max-height: 136px;
    padding-right: 96px;
    resize: vertical;
}

.composer-tools {
    position: absolute;
    top: 7px;
    right: 7px;
    display: flex;
    gap: 6px;
}

.composer-tools .icon-btn {
    width: 32px;
    min-width: 32px;
    min-height: 32px;
    background: #ffffff;
}

.composer-tools .icon-btn.active {
    border-color: #12804f;
    color: #12804f;
    background: #eef9f3;
}

.composer > .primary-btn {
    min-height: 58px;
    padding: 0 14px;
    white-space: nowrap;
}

.attached-media {
    min-height: 52px;
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 34px;
    align-items: center;
    gap: 9px;
    padding: 6px 8px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #f8fafc;
}

.attached-media img,
.attached-media video,
.attached-media > .app-icon {
    width: 44px;
    height: 40px;
    border-radius: 8px;
    background: #eef2f7;
    object-fit: cover;
}

.attached-media > .app-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #12804f;
}

.attached-media span {
    display: grid;
    min-width: 0;
    gap: 2px;
}

.attached-media strong,
.attached-media small {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.attached-media strong {
    color: #334155;
    font-size: 0.86rem;
    font-weight: 800;
}

.attached-media small {
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 750;
}

.attached-media small.warning {
    color: #be123c;
}

.emoji-panel {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    z-index: 5;
    width: 244px;
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 6px;
    padding: 10px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 18px 36px rgba(25, 37, 55, 0.18);
}

.emoji-panel button {
    width: 32px;
    height: 32px;
    min-height: 32px;
    border: 0;
    border-radius: 8px;
    background: #f4f7fa;
    padding: 0;
    font-size: 1.1rem;
}

.conversation-details {
    min-width: 0;
    min-height: 0;
    display: grid;
    align-content: start;
    gap: 12px;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px;
    background: #ffffff;
}

.detail-card {
    min-width: 0;
    display: grid;
    gap: 10px;
    padding: 12px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #fbfcfe;
    box-shadow: none;
}

.detail-card-title {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
}

.detail-card-title h3,
.detail-card-title p,
.notes-composer h3,
.notes-composer p {
    margin: 0;
}

.detail-card-title h3,
.notes-composer h3 {
    color: #0f172a;
    font-size: 0.94rem;
    line-height: 1.2;
    font-weight: 820;
}

.detail-card-title p,
.notes-composer p {
    margin-top: 3px;
    color: #64748b;
    font-size: 0.78rem;
    overflow-wrap: anywhere;
}

.detail-card-title > .app-icon {
    flex: 0 0 auto;
    color: #12804f;
}

.conversation-details .triage-strip,
.conversation-details .template-send,
.conversation-details .team-notes {
    margin: 0;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #fbfcfe;
}

.triage-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.triage-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 9px;
    margin: 0;
}

.triage-grid label,
.quick-chat-fields label {
    min-width: 0;
}

.triage-grid label > span {
    display: block;
    margin-bottom: 5px;
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 850;
    text-transform: uppercase;
}

.triage-grid input,
.triage-grid select {
    min-height: 38px;
    padding: 8px 10px;
    font-size: 0.86rem;
}

.conversation-details .template-send {
    display: grid;
    grid-template-columns: 1fr;
    gap: 8px;
    padding: 12px;
}

.conversation-details .template-send select,
.conversation-details .template-send input,
.conversation-details .template-send button {
    min-height: 38px;
    font-size: 0.86rem;
}

.conversation-details .team-notes {
    display: grid;
    gap: 10px;
    padding: 12px;
}

.notes-composer {
    display: grid;
    grid-template-columns: 1fr;
    gap: 8px;
    align-items: stretch;
}

.notes-composer textarea {
    min-height: 72px;
    resize: vertical;
}

.notes-list {
    max-height: 230px;
    display: grid;
    gap: 7px;
    overflow-y: auto;
    padding-right: 2px;
}

.notes-list article {
    padding: 9px 10px;
    border: 1px solid #e1e8f0;
    border-radius: 8px;
    background: #ffffff;
}

.notes-list article p {
    margin: 0;
    color: #1f2937;
    line-height: 1.38;
}

.notes-list span {
    display: block;
    margin-top: 5px;
    color: #64748b;
    font-size: 0.72rem;
}

.conversation-list,
.message-list,
.quick-replies,
.conversation-details,
.notes-list {
    scrollbar-width: thin;
    scrollbar-color: #aebdcb transparent;
}

.conversation-list::-webkit-scrollbar,
.message-list::-webkit-scrollbar,
.quick-replies::-webkit-scrollbar,
.conversation-details::-webkit-scrollbar,
.notes-list::-webkit-scrollbar {
    width: 10px;
    height: 10px;
}

.conversation-list::-webkit-scrollbar-thumb,
.message-list::-webkit-scrollbar-thumb,
.quick-replies::-webkit-scrollbar-thumb,
.conversation-details::-webkit-scrollbar-thumb,
.notes-list::-webkit-scrollbar-thumb {
    border: 3px solid transparent;
    border-radius: 999px;
    background: #aebdcb;
    background-clip: content-box;
}

.conversation-list::-webkit-scrollbar-thumb:hover,
.message-list::-webkit-scrollbar-thumb:hover,
.quick-replies::-webkit-scrollbar-thumb:hover,
.conversation-details::-webkit-scrollbar-thumb:hover,
.notes-list::-webkit-scrollbar-thumb:hover {
    background: #8294a8;
    background-clip: content-box;
}

@media (max-width: 1280px) {
    .inbox-layout {
        grid-template-columns: minmax(310px, 360px) minmax(0, 1fr);
    }

    .chat-workbench {
        grid-template-columns: minmax(0, 1fr) minmax(264px, 288px);
    }
}

@media (max-width: 1060px) {
    .inbox-layout {
        grid-template-columns: 1fr;
    }

    .conversation-panel {
        height: auto;
        min-height: 0;
    }

    .conversation-list {
        max-height: min(430px, 58vh);
    }

    .chat-panel {
        height: min(780px, calc(100vh - 48px));
        min-height: 640px;
    }
}

@media (max-width: 820px) {
    .inbox-command-bar,
    .quick-chat-header,
    .chat-header {
        align-items: stretch;
        flex-direction: column;
    }

    .toolbar-actions,
    .header-actions {
        justify-content: stretch;
        flex-wrap: wrap;
    }

    .toolbar-actions > *,
    .header-actions > * {
        flex: 1 1 auto;
    }

    .chat-workbench {
        grid-template-columns: 1fr;
        overflow-y: auto;
    }

    .chat-thread {
        min-height: 560px;
        border-right: 0;
        border-bottom: 1px solid #e3eaf2;
    }

    .conversation-details {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        overflow: visible;
    }

    .conversation-details .team-notes {
        grid-column: 1 / -1;
    }

    .triage-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 640px) {
    .inbox-layout {
        gap: 12px;
    }

    .inbox-command-bar {
        min-height: 0;
        padding: 14px;
    }

    .conversation-panel,
    .chat-panel {
        height: auto;
        min-height: 0;
    }

    .filter-row,
    .filter-actions,
    .conversation-details,
    .triage-grid,
    .composer {
        grid-template-columns: 1fr;
    }

    .conversation-list {
        max-height: 56vh;
        padding: 8px;
    }

    .conversation-list .conversation-row {
        grid-template-columns: 26px minmax(0, 1fr);
    }

    .conversation-list .conversation-row .conversation-item {
        min-height: 88px;
        grid-template-columns: 38px minmax(0, 1fr);
        padding: 9px;
    }

    .conversation-list .avatar {
        width: 38px;
        height: 38px;
    }

    .chat-header {
        padding: 14px;
    }

    .chat-thread {
        min-height: 620px;
    }

    .message-list {
        min-height: 360px;
        padding: 16px 12px;
    }

    .message-bubble {
        max-width: 92%;
    }

    .quick-replies {
        padding: 9px 12px;
    }

    .quick-replies button {
        max-width: 86vw;
    }

    .composer {
        padding: 10px 12px 12px;
    }

    .composer > .primary-btn {
        min-height: 46px;
    }

    .conversation-details {
        padding: 10px;
    }

    .notes-list {
        max-height: 180px;
    }
}

/* Final inbox workspace polish: horizontal panes with stable CRM proportions. */
.crm-shell {
    --inbox-pane-height: clamp(500px, calc(100vh - 384px), 700px);
    --inbox-rail-min: 1240px;
    --inbox-list-width: 386px;
    --inbox-details-width: 318px;
}

.crm-page-inbox {
    padding-bottom: 28px;
}

.crm-page-inbox .crm-header {
    min-height: 0;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 18px;
    padding: 16px 18px;
}

.crm-page-inbox .crm-header h1 {
    margin: 6px 0;
    font-size: clamp(1.52rem, 2vw, 1.9rem);
    line-height: 1.12;
}

.crm-page-inbox .eyebrow {
    margin: 0 0 4px;
}

.crm-page-inbox .subtitle {
    max-width: 760px;
    margin: 0;
    font-size: 0.92rem;
    line-height: 1.4;
}

.crm-page-inbox .header-facts {
    margin-top: 10px;
    gap: 8px;
}

.crm-page-inbox .header-facts span {
    min-height: 30px;
    padding: 6px 10px;
    border-radius: 8px;
    font-size: 0.8rem;
}

.crm-page-inbox .header-status {
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
}

.crm-page-inbox .live-pill {
    min-height: 38px;
}

.crm-page-inbox .status-box {
    min-width: 232px;
    min-height: 54px;
}

.crm-page-inbox .summary-strip {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin: 12px 0;
}

.crm-page-inbox .summary-card {
    min-height: 66px;
    grid-template-columns: 42px minmax(0, 1fr);
    gap: 12px;
    padding: 11px 14px;
}

.crm-page-inbox .summary-card > span {
    width: 42px;
    height: 42px;
    border-radius: 8px;
}

.crm-page-inbox .summary-card p {
    font-size: 0.72rem;
}

.crm-page-inbox .summary-card strong {
    font-size: 1.28rem;
    line-height: 1.1;
}

.inbox-layout {
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
    gap: 14px;
    overflow: visible;
}

.inbox-command-bar,
.quick-chat-card,
.inbox-workspace-scroll {
    grid-column: 1 / -1;
}

.inbox-command-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 68px;
    padding: 14px 16px;
    border-color: #c8d6e3;
    background: #ffffff;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.inbox-command-bar h2 {
    font-size: 1.08rem;
    letter-spacing: 0;
}

.inbox-command-bar p {
    color: #607086;
    font-size: 0.84rem;
}

.inbox-workspace-scroll {
    width: 100%;
    min-width: 0;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    padding: 0 0 10px;
    scrollbar-gutter: stable;
    scrollbar-width: thin;
    scrollbar-color: #8fa2b6 #e6ecf3;
}

.inbox-workspace-scroll::-webkit-scrollbar {
    height: 12px;
}

.inbox-workspace-scroll::-webkit-scrollbar-track {
    border-radius: 999px;
    background: #e6ecf3;
}

.inbox-workspace-scroll::-webkit-scrollbar-thumb {
    border: 3px solid #e6ecf3;
    border-radius: 999px;
    background: #8fa2b6;
    background-clip: content-box;
}

.inbox-workspace-scroll::-webkit-scrollbar-thumb:hover {
    background: #647890;
    background-clip: content-box;
}

.inbox-workspace {
    width: max(100%, var(--inbox-rail-min));
    min-width: var(--inbox-rail-min);
    display: grid;
    grid-template-columns: var(--inbox-list-width) minmax(0, 1fr);
    align-items: stretch;
    gap: 14px;
}

.conversation-panel,
.chat-panel {
    height: var(--inbox-pane-height);
    min-height: var(--inbox-pane-height);
    max-height: var(--inbox-pane-height);
    border: 1px solid #c8d6e3;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 14px 34px rgba(15, 23, 42, 0.07);
}

.conversation-panel {
    width: var(--inbox-list-width);
    min-width: var(--inbox-list-width);
}

.conversation-panel .panel-heading {
    min-height: 66px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
}

.filter-stack {
    grid-template-columns: 1fr;
    padding: 10px;
    background: #f6f9fc;
}

.filter-row,
.filter-actions {
    gap: 7px;
}

.filter-stack input,
.filter-stack select,
.bulk-send-card textarea {
    border-radius: 8px;
    box-shadow: none;
}

.bulk-send-card {
    padding: 9px 10px;
    background: #fbfdff;
}

.conversation-list {
    padding: 9px;
    background: #f3f7fb;
}

.conversation-list .conversation-row {
    grid-template-columns: 30px minmax(0, 1fr);
    gap: 8px;
}

.conversation-select {
    min-height: 90px;
    border-color: #d7e2ee;
    background: #fbfcfe;
}

.conversation-list .conversation-row .conversation-item {
    min-height: 90px;
    grid-template-columns: 40px minmax(0, 1fr);
    padding: 10px;
    border-color: #d7e2ee;
}

.conversation-list .conversation-item.active {
    border-color: #5ed7a1;
    background: #eefbf5;
    box-shadow: inset 4px 0 0 #0f7a4d, 0 8px 18px rgba(15, 122, 77, 0.1);
}

.conversation-list .chip-row {
    flex-wrap: nowrap;
    overflow: hidden;
}

.conversation-list .chip {
    max-width: 116px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.chat-panel {
    min-width: 0;
}

.chat-panel > .empty-state.tall {
    height: 100%;
    min-height: 100%;
    margin: 0;
    border: 0;
    background: #ffffff;
}

.chat-header {
    min-height: 70px;
    padding: 12px 14px;
}

.chat-title h2 {
    max-width: 360px;
    overflow: hidden;
    color: #111827;
    font-size: 1.02rem;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.chat-title p {
    max-width: 460px;
    overflow: hidden;
    color: #5f6f85;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.header-actions {
    min-width: max-content;
}

.chat-workbench {
    min-height: 0;
    grid-template-columns: minmax(0, 1fr) var(--inbox-details-width);
}

.chat-thread {
    min-width: 0;
    min-height: 0;
    border-right: 1px solid #e1e8f0;
    border-bottom: 0;
}

.message-list {
    padding: 18px;
    background:
        linear-gradient(135deg, rgba(203, 213, 225, 0.16) 25%, transparent 25%) 0 0 / 26px 26px,
        linear-gradient(135deg, transparent 75%, rgba(203, 213, 225, 0.14) 75%) 0 0 / 26px 26px,
        #f6f9fc;
}

.message-bubble {
    max-width: min(74%, 620px);
    border-color: #d5e0eb;
    box-shadow: 0 6px 14px rgba(15, 23, 42, 0.055);
}

.message-bubble.outbound {
    border-color: #9ee7c4;
    background: #e2f8eb;
}

.quick-replies {
    flex-wrap: nowrap;
    scrollbar-width: thin;
}

.composer {
    grid-template-columns: minmax(0, 1fr) 116px;
    gap: 9px;
    padding: 11px 13px 13px;
}

.composer-shell textarea {
    min-height: 56px;
    padding-right: 88px;
}

.conversation-details {
    width: var(--inbox-details-width);
    min-width: var(--inbox-details-width);
    grid-template-columns: 1fr;
    overflow-y: auto;
    padding: 10px;
    background: #ffffff;
}

.detail-card {
    padding: 11px;
    border-color: #d7e2ee;
    background: #fbfcfe;
}

.notes-list {
    max-height: 214px;
}

@media (min-width: 1540px) {
    .crm-shell {
        --inbox-rail-min: 100%;
        --inbox-list-width: 402px;
        --inbox-details-width: 336px;
    }

    .message-list {
        padding: 22px;
    }
}

@media (max-width: 1280px) {
    .crm-shell {
        --inbox-rail-min: 1180px;
        --inbox-list-width: 360px;
        --inbox-details-width: 304px;
    }

    .chat-title h2 {
        max-width: 300px;
    }

    .chat-title p {
        max-width: 360px;
    }
}

@media (max-width: 1100px) {
    .crm-shell {
        --inbox-pane-height: clamp(430px, calc(100vh - 470px), 640px);
        --inbox-rail-min: 1120px;
        --inbox-list-width: 348px;
        --inbox-details-width: 294px;
    }

    .inbox-workspace-scroll {
        padding-bottom: 12px;
    }

    .conversation-panel,
    .chat-panel {
        height: var(--inbox-pane-height);
        min-height: var(--inbox-pane-height);
        max-height: var(--inbox-pane-height);
    }

    .toolbar-actions,
    .header-actions {
        flex-wrap: nowrap;
    }

    .toolbar-actions > *,
    .header-actions > * {
        width: auto;
        flex: 0 0 auto;
    }
}

@media (max-width: 820px) {
    .crm-shell {
        --inbox-pane-height: clamp(430px, calc(100vh - 470px), 620px);
        --inbox-rail-min: 1056px;
        --inbox-list-width: 326px;
        --inbox-details-width: 276px;
    }

    .inbox-command-bar,
    .quick-chat-header,
    .chat-header {
        align-items: stretch;
        flex-direction: column;
    }

    .chat-workbench {
        grid-template-columns: minmax(0, 1fr) var(--inbox-details-width);
        overflow: hidden;
    }

    .conversation-details {
        grid-template-columns: 1fr;
        overflow-y: auto;
    }

    .triage-grid {
        grid-template-columns: 1fr;
    }

    .conversation-details .team-notes {
        grid-column: auto;
    }

    .chat-thread {
        min-height: 0;
        border-right: 1px solid #e1e8f0;
        border-bottom: 0;
    }

    .message-list {
        min-height: 0;
    }
}

@media (max-width: 640px) {
    .crm-shell {
        --inbox-pane-height: 560px;
        --inbox-rail-min: 980px;
        --inbox-list-width: 304px;
        --inbox-details-width: 254px;
    }

    .crm-page-inbox .crm-header {
        grid-template-columns: 1fr;
        gap: 12px;
        padding: 16px;
    }

    .crm-page-inbox .header-status {
        display: grid;
        grid-template-columns: 1fr;
        gap: 10px;
    }

    .crm-page-inbox .status-box {
        min-width: 0;
    }

    .crm-page-inbox .summary-strip {
        display: flex;
        overflow-x: auto;
        gap: 10px;
        margin: 10px 0 12px;
        padding-bottom: 8px;
        scrollbar-width: thin;
    }

    .crm-page-inbox .summary-card {
        flex: 0 0 178px;
        min-height: 74px;
    }

    .inbox-command-bar {
        padding: 12px;
    }

    .inbox-command-bar .toolbar-actions {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 42px 42px minmax(108px, auto);
        gap: 8px;
    }

    .inbox-command-bar .sync-status {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .conversation-panel,
    .chat-panel {
        height: var(--inbox-pane-height);
        min-height: var(--inbox-pane-height);
    }

    .conversation-list {
        max-height: none;
    }

    .conversation-list .conversation-row {
        grid-template-columns: 28px minmax(0, 1fr);
    }

    .conversation-select {
        min-height: 88px;
    }

    .conversation-list .conversation-row .conversation-item {
        min-height: 88px;
        grid-template-columns: 38px minmax(0, 1fr);
        padding: 9px;
    }

    .chat-header {
        align-items: center;
        flex-direction: row;
        padding: 12px;
    }

    .chat-title {
        flex: 1 1 auto;
    }

    .chat-title h2,
    .chat-title p {
        max-width: 100%;
    }

    .chat-header .header-actions {
        flex-direction: row;
        justify-content: flex-end;
    }

    .message-list {
        padding: 14px 12px;
    }

    .message-bubble {
        max-width: 90%;
    }

    .composer {
        grid-template-columns: minmax(0, 1fr) 104px;
        padding: 10px 12px 12px;
    }

    .composer > .primary-btn {
        min-height: 46px;
        padding: 0 10px;
    }

    .conversation-details {
        padding: 9px;
    }
}

/* Conversation list usability: taller readable rail with its own scroll. */
.crm-page-inbox {
    --inbox-pane-height: clamp(500px, calc(100vh - 380px), 780px);
    --inbox-list-width: 420px;
}

.crm-page-inbox .conversation-panel {
    display: flex;
    flex-direction: column;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-gutter: stable;
    scrollbar-width: thin;
    scrollbar-color: #8fa2b6 #e6ecf3;
    background: #ffffff;
}

.crm-page-inbox .conversation-panel::-webkit-scrollbar {
    width: 10px;
}

.crm-page-inbox .conversation-panel::-webkit-scrollbar-track {
    border-radius: 999px;
    background: #e6ecf3;
}

.crm-page-inbox .conversation-panel::-webkit-scrollbar-thumb {
    border: 3px solid #e6ecf3;
    border-radius: 999px;
    background: #8fa2b6;
    background-clip: content-box;
}

.crm-page-inbox .conversation-panel .panel-heading,
.crm-page-inbox .filter-stack,
.crm-page-inbox .bulk-send-card {
    flex: 0 0 auto;
}

.crm-page-inbox .conversation-list {
    flex: 1 1 0;
    min-height: 0;
    max-height: none;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px;
    background: #eef4f8;
    scrollbar-gutter: stable both-edges;
}

.crm-page-inbox .conversation-list .conversation-row {
    grid-template-columns: 32px minmax(0, 1fr);
    gap: 9px;
    margin-bottom: 10px;
}

.crm-page-inbox .conversation-select {
    min-height: 98px;
    border-color: #cfdbea;
    background: #ffffff;
}

.crm-page-inbox .conversation-list .conversation-row .conversation-item {
    min-height: 98px;
    grid-template-columns: 44px minmax(0, 1fr);
    gap: 12px;
    padding: 12px;
    border-color: #cfdbea;
    background: #ffffff;
}

.crm-page-inbox .conversation-list .avatar {
    width: 44px;
    height: 44px;
    font-size: 0.88rem;
}

.crm-page-inbox .conversation-top strong {
    font-size: 0.98rem;
}

.crm-page-inbox .conversation-copy p {
    display: -webkit-box;
    margin-top: 6px;
    color: #43546a;
    font-size: 0.86rem;
    white-space: normal;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
}

.crm-page-inbox .conversation-list .chip-row {
    flex-wrap: wrap;
    gap: 6px;
}

.crm-page-inbox .conversation-list .chip {
    max-width: 132px;
}

@media (max-width: 1280px) {
    .crm-page-inbox {
        --inbox-list-width: 380px;
    }
}

@media (max-width: 820px) {
    .crm-page-inbox {
        --inbox-pane-height: 560px;
        --inbox-list-width: 346px;
    }

    .crm-page-inbox .conversation-list {
        min-height: 0;
    }
}

@media (max-width: 640px) {
    .crm-page-inbox {
        --inbox-pane-height: 560px;
        --inbox-list-width: 318px;
    }

    .crm-page-inbox .conversation-list .conversation-row {
        grid-template-columns: 28px minmax(0, 1fr);
    }

    .crm-page-inbox .conversation-list .conversation-row .conversation-item {
        grid-template-columns: 40px minmax(0, 1fr);
        padding: 10px;
    }
}

/* Inbox left rail final layout: keep tools scrollable without hiding chat rows. */
.crm-page-inbox {
    --inbox-controls-height: clamp(170px, 24vh, 224px);
}

.crm-page-inbox .conversation-panel {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr);
    overflow: hidden;
}

.conversation-controls-scroll {
    min-height: 0;
    max-height: var(--inbox-controls-height);
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    border-bottom: 1px solid #dce6f0;
    background: linear-gradient(180deg, #f8fbfe 0%, #ffffff 100%);
    scrollbar-gutter: stable;
    scrollbar-width: thin;
    scrollbar-color: #8fa2b6 #e6ecf3;
}

.conversation-controls-scroll::-webkit-scrollbar {
    width: 10px;
}

.conversation-controls-scroll::-webkit-scrollbar-track {
    background: #e6ecf3;
}

.conversation-controls-scroll::-webkit-scrollbar-thumb {
    border: 3px solid #e6ecf3;
    border-radius: 999px;
    background: #8fa2b6;
    background-clip: content-box;
}

.conversation-controls-scroll::-webkit-scrollbar-thumb:hover {
    background: #647890;
    background-clip: content-box;
}

.crm-page-inbox .conversation-panel .filter-stack,
.crm-page-inbox .conversation-panel .bulk-send-card {
    border-bottom: 0;
}

.crm-page-inbox .conversation-panel .filter-stack {
    border-bottom: 1px solid #e5edf5;
}

.crm-page-inbox .conversation-list {
    min-height: 0;
    overflow-y: auto;
    border-top: 0;
    background:
        linear-gradient(180deg, #f6f9fc 0%, #eef4f8 100%);
}

.crm-page-inbox .conversation-list .conversation-row .conversation-item {
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 18px rgba(15, 23, 42, 0.04);
}

@media (max-width: 1280px) {
    .crm-page-inbox {
        --inbox-controls-height: clamp(162px, 23vh, 208px);
    }
}

@media (max-width: 640px) {
    .crm-page-inbox {
        --inbox-controls-height: 188px;
    }
}

/* Collapsible CRM navigation: collapse the shell column so the workspace can use the full window. */
.crm-shell {
    --crm-sidebar-width: 264px;
    grid-template-columns: var(--crm-sidebar-width) minmax(0, 1fr);
    transition: grid-template-columns 0.24s ease;
}

.crm-sidebar {
    width: var(--crm-sidebar-width);
    min-width: var(--crm-sidebar-width);
    max-width: var(--crm-sidebar-width);
    overflow: hidden;
    transition: transform 0.24s ease, opacity 0.2s ease, padding 0.2s ease, border-color 0.2s ease;
    will-change: transform;
}

.sidebar-top {
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 38px;
    align-items: center;
    gap: 8px;
}

.sidebar-top .sidebar-brand {
    min-width: 0;
}

.sidebar-toggle-button,
.sidebar-restore-button {
    width: 38px;
    height: 38px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.15s ease;
}

.sidebar-toggle-button {
    border: 1px solid rgba(203, 213, 225, 0.22);
    background: rgba(15, 23, 42, 0.46);
    color: #cbd5e1;
}

.sidebar-toggle-button:hover {
    border-color: rgba(203, 213, 225, 0.44);
    background: rgba(255, 255, 255, 0.1);
    color: #ffffff;
}

.sidebar-restore-button {
    position: fixed;
    top: 18px;
    left: 18px;
    z-index: 80;
    border: 1px solid rgba(5, 150, 105, 0.32);
    background: #0f7a4d;
    color: #ffffff;
    box-shadow: 0 14px 32px rgba(15, 23, 42, 0.18);
}

.sidebar-restore-button:hover {
    background: #07543a;
    transform: translateY(-1px);
}

.crm-shell.sidebar-collapsed {
    grid-template-columns: 0 minmax(0, 1fr);
}

.crm-shell.sidebar-collapsed .crm-sidebar {
    transform: translateX(calc(-1 * var(--crm-sidebar-width)));
    opacity: 0;
    pointer-events: none;
}

.crm-shell.sidebar-collapsed .crm-page {
    padding-left: clamp(72px, 5vw, 92px);
}

@media (max-width: 1100px) {
    .crm-shell {
        grid-template-columns: 1fr;
    }

    .crm-shell.sidebar-collapsed {
        grid-template-columns: 1fr;
    }

    .crm-sidebar {
        width: 100%;
        min-width: 0;
        max-width: none;
    }

    .crm-shell.sidebar-collapsed .crm-sidebar {
        height: 0;
        min-height: 0;
        max-height: 0;
        padding-top: 0;
        padding-bottom: 0;
        border-color: transparent;
        transform: translateY(-110%);
    }

    .crm-shell.sidebar-collapsed .crm-page {
        padding-top: 70px;
        padding-left: clamp(18px, 2.4vw, 38px);
    }

    .sidebar-restore-button {
        top: 12px;
        left: 12px;
    }
}

@media (max-width: 640px) {
    .crm-sidebar {
        grid-template-columns: 1fr;
    }

    .crm-shell.sidebar-collapsed .crm-page {
        padding: 64px 10px 28px;
    }

    .sidebar-top {
        grid-template-columns: minmax(0, 1fr) 38px;
    }
}

/* Inbox workspace: remove the right details rail and give the list/chat room to breathe. */
.crm-page-inbox {
    --inbox-pane-height: clamp(640px, calc(100vh - 236px), 900px);
    --inbox-list-width: clamp(360px, 29vw, 470px);
    --inbox-rail-min: 0px;
}

.crm-page-inbox .inbox-workspace-scroll {
    overflow-x: hidden;
    padding-bottom: 0;
}

.crm-page-inbox .inbox-workspace {
    width: 100%;
    min-width: 0;
    grid-template-columns: minmax(340px, var(--inbox-list-width)) minmax(0, 1fr);
    gap: 14px;
}

.crm-page-inbox .conversation-panel,
.crm-page-inbox .chat-panel {
    width: 100%;
    min-width: 0;
    height: var(--inbox-pane-height);
    min-height: var(--inbox-pane-height);
    max-height: var(--inbox-pane-height);
}

.crm-page-inbox .conversation-panel {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr);
    overflow: hidden;
}

.crm-page-inbox .conversation-panel .panel-heading {
    min-height: 58px;
    padding: 10px 12px;
    border-bottom: 1px solid #dce6f0;
}

.crm-page-inbox .conversation-panel .panel-heading h3 {
    font-size: 1rem;
}

.crm-page-inbox .conversation-panel .panel-heading p {
    margin-top: 3px;
    color: #5f6f85;
    font-size: 0.8rem;
}

.crm-page-inbox .conversation-controls-scroll {
    max-height: none;
    overflow: visible;
    border-bottom: 1px solid #dce6f0;
    background: #ffffff;
}

.crm-page-inbox .filter-stack {
    display: grid;
    gap: 7px;
    padding: 10px 12px;
    border-bottom: 1px solid #e5edf5;
    background: #f8fbfe;
}

.conversation-filter-drawer {
    border: 1px solid #d5e0ec;
    border-radius: 8px;
    background: #ffffff;
}

.conversation-filter-drawer > summary {
    min-height: 36px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 7px 10px;
    color: #334155;
    cursor: pointer;
    list-style: none;
}

.conversation-filter-drawer > summary::-webkit-details-marker {
    display: none;
}

.conversation-filter-drawer > summary span {
    color: #0f172a;
    font-size: 0.82rem;
    font-weight: 850;
}

.conversation-filter-drawer > summary small {
    min-width: 0;
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 750;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.conversation-filter-drawer[open] > summary {
    border-bottom: 1px solid #e5edf5;
}

.conversation-filter-grid {
    display: grid;
    gap: 8px;
    padding: 8px;
}

.crm-page-inbox .filter-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.crm-page-inbox .filter-actions {
    min-height: 32px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.crm-page-inbox .filter-stack input,
.crm-page-inbox .filter-stack select {
    min-height: 38px;
    padding: 8px 10px;
    font-size: 0.86rem;
}

.bulk-send-drawer {
    background: #ffffff;
}

.bulk-send-drawer > summary {
    min-height: 40px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 12px;
    color: #334155;
    cursor: pointer;
    list-style: none;
}

.bulk-send-drawer > summary::-webkit-details-marker {
    display: none;
}

.bulk-send-drawer > summary span {
    min-width: 0;
    display: grid;
    gap: 2px;
}

.bulk-send-drawer > summary strong {
    font-size: 0.82rem;
    line-height: 1.15;
}

.bulk-send-drawer > summary small {
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 750;
}

.bulk-send-drawer > summary .app-icon {
    flex: 0 0 auto;
    color: #12804f;
}

.bulk-send-drawer[open] > summary {
    border-bottom: 1px solid #e5edf5;
}

.bulk-send-drawer .bulk-send-card {
    margin: 0;
    padding: 10px 12px 12px;
    border: 0;
    border-radius: 0;
    background: #fbfdff;
    box-shadow: none;
}

.crm-page-inbox .conversation-list {
    min-height: 0;
    overflow-y: auto;
    padding: 10px 12px;
    border-top: 0;
    background: #f2f6fa;
}

.crm-page-inbox .conversation-list .conversation-row {
    grid-template-columns: 28px minmax(0, 1fr);
    gap: 8px;
    margin-bottom: 8px;
}

.crm-page-inbox .conversation-select {
    min-height: 82px;
    border-color: #d4dfeb;
    background: #ffffff;
}

.crm-page-inbox .conversation-list .conversation-row .conversation-item {
    min-height: 82px;
    grid-template-columns: 40px minmax(0, 1fr);
    gap: 10px;
    padding: 9px 10px;
    border-color: #d4dfeb;
    background: #ffffff;
    box-shadow: none;
}

.crm-page-inbox .conversation-list .conversation-row .conversation-item:hover {
    border-color: #9fb0c3;
    background: #fbfdff;
    box-shadow: 0 6px 16px rgba(15, 23, 42, 0.055);
}

.crm-page-inbox .conversation-list .conversation-item.active {
    border-color: #34d399;
    background: #effcf6;
    box-shadow: inset 4px 0 0 #0f7a4d;
}

.crm-page-inbox .conversation-list .conversation-item.unread:not(.active) {
    border-color: #93c5fd;
    box-shadow: inset 4px 0 0 #2563eb;
}

.crm-page-inbox .conversation-list .avatar {
    width: 40px;
    height: 40px;
    font-size: 0.82rem;
}

.conversation-title-stack {
    min-width: 0;
    display: grid;
    gap: 1px;
}

.conversation-title-stack strong,
.conversation-title-stack small {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.conversation-title-stack strong {
    color: #0f172a;
    font-size: 0.9rem;
    line-height: 1.15;
    font-weight: 850;
}

.conversation-title-stack small {
    color: #66778d;
    font-size: 0.72rem;
    font-weight: 750;
}

.crm-page-inbox .conversation-top {
    align-items: flex-start;
}

.crm-page-inbox .conversation-top > span {
    padding-top: 1px;
    font-size: 0.7rem;
}

.crm-page-inbox .conversation-copy p {
    display: -webkit-box;
    margin: 4px 0 0;
    color: #43546a;
    font-size: 0.78rem;
    line-height: 1.24;
    white-space: normal;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 1;
}

.crm-page-inbox .conversation-list .chip-row {
    gap: 5px;
    margin-top: 6px;
}

.crm-page-inbox .conversation-list .chip {
    max-width: 112px;
    min-height: 22px;
    padding: 3px 7px;
    font-size: 0.68rem;
}

.crm-page-inbox .chat-workbench {
    flex: 1 1 auto;
    min-height: 0;
    grid-template-columns: minmax(0, 1fr);
}

.crm-page-inbox .chat-thread {
    border-right: 0;
}

.chat-triage-bar {
    flex: 0 0 auto;
    display: grid;
    gap: 9px;
    padding: 10px 14px;
    border-bottom: 1px solid #e3eaf2;
    background: #fbfdff;
}

.triage-summary {
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
}

.inline-triage-grid {
    display: grid;
    grid-template-columns: minmax(126px, 0.7fr) minmax(140px, 0.8fr) minmax(148px, 0.75fr) minmax(190px, 1fr);
    gap: 8px;
}

.inline-triage-grid label {
    min-width: 0;
}

.inline-triage-grid label > span {
    display: block;
    margin-bottom: 4px;
    color: #64748b;
    font-size: 0.7rem;
    font-weight: 850;
    line-height: 1.1;
    text-transform: uppercase;
}

.inline-triage-grid input,
.inline-triage-grid select {
    width: 100%;
    min-height: 36px;
    padding: 7px 9px;
    border-radius: 8px;
    font-size: 0.84rem;
}

.chat-context-drawer {
    flex: 0 0 auto;
    border-bottom: 1px solid #e3eaf2;
    background: #ffffff;
}

.chat-context-drawer > summary {
    min-height: 42px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 14px;
    color: #334155;
    cursor: pointer;
    list-style: none;
}

.chat-context-drawer > summary::-webkit-details-marker {
    display: none;
}

.chat-context-drawer > summary span {
    color: #0f172a;
    font-size: 0.86rem;
    font-weight: 850;
}

.chat-context-drawer > summary small {
    color: #64748b;
    font-size: 0.76rem;
    font-weight: 750;
}

.chat-context-drawer[open] > summary {
    border-bottom: 1px solid #e5edf5;
}

.chat-context-grid {
    display: grid;
    grid-template-columns: minmax(280px, 0.9fr) minmax(320px, 1.1fr);
    gap: 10px;
    padding: 10px 14px 12px;
    background: #f8fbfe;
}

.chat-context-grid .detail-card {
    margin: 0;
    border-color: #d7e2ee;
    background: #ffffff;
}

.chat-context-grid .template-send {
    grid-template-columns: minmax(180px, 1fr) 92px minmax(150px, 0.9fr) minmax(118px, auto);
    align-items: end;
    gap: 8px;
}

.chat-context-grid .template-send .detail-card-title {
    grid-column: 1 / -1;
}

.chat-context-grid .template-send select,
.chat-context-grid .template-send input,
.chat-context-grid .template-send button {
    min-height: 38px;
}

.chat-context-grid .team-notes {
    grid-template-columns: minmax(240px, 0.85fr) minmax(220px, 1fr);
    align-items: start;
}

.chat-context-grid .notes-list {
    max-height: 160px;
}

.crm-page-inbox .message-list {
    padding: 20px;
}

.crm-page-inbox .message-bubble {
    max-width: min(78%, 780px);
}

.crm-page-inbox .composer {
    grid-template-columns: minmax(0, 1fr) 122px;
}

@media (max-width: 1180px) {
    .crm-page-inbox {
        --inbox-list-width: clamp(330px, 34vw, 390px);
    }

    .inline-triage-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .chat-context-grid,
    .chat-context-grid .template-send,
    .chat-context-grid .team-notes {
        grid-template-columns: 1fr;
    }
}

@media (max-width: 820px) {
    .crm-page-inbox {
        --inbox-pane-height: 620px;
    }

    .crm-page-inbox .inbox-workspace {
        grid-template-columns: minmax(0, 1fr);
    }

    .crm-page-inbox .conversation-panel {
        height: 470px;
        min-height: 470px;
        max-height: 470px;
    }

    .crm-page-inbox .chat-panel {
        height: var(--inbox-pane-height);
        min-height: var(--inbox-pane-height);
    }

    .chat-header {
        align-items: stretch;
        flex-direction: column;
    }

    .chat-header .header-actions {
        justify-content: flex-start;
    }
}

@media (max-width: 560px) {
    .crm-page-inbox {
        --inbox-pane-height: 600px;
    }

    .crm-page-inbox .filter-row,
    .inline-triage-grid {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .conversation-panel {
        height: 440px;
        min-height: 440px;
        max-height: 440px;
    }

    .crm-page-inbox .conversation-list .conversation-row {
        grid-template-columns: 26px minmax(0, 1fr);
    }

    .crm-page-inbox .conversation-list .conversation-row .conversation-item {
        grid-template-columns: 36px minmax(0, 1fr);
    }

    .crm-page-inbox .conversation-list .avatar {
        width: 36px;
        height: 36px;
    }

    .crm-page-inbox .composer {
        grid-template-columns: 1fr;
    }
}

/* Current delivery queue layout. Keep this after older campaign styles. */
.campaign-workspace {
    grid-template-columns: minmax(620px, 1.18fr) minmax(430px, 0.82fr);
}

.campaign-queue-panel {
    align-self: start;
    max-height: calc(100vh - 118px);
    overflow-y: auto;
    border-color: #c7d4e3;
    background: #f6f9fc;
}

.scheduled-campaigns-header {
    position: sticky;
    top: 0;
    z-index: 5;
    align-items: flex-start;
    padding: 18px;
    border-bottom: 1px solid #e1e8f0;
    background: #ffffff;
    box-shadow: 0 8px 18px rgba(15, 23, 42, 0.04);
}

.scheduled-header-copy {
    min-width: 0;
}

.scheduled-header-copy h2 {
    margin-top: 4px;
    font-size: 1.28rem;
    line-height: 1.18;
}

.scheduled-header-copy p:not(.eyebrow) {
    max-width: 320px;
    margin-top: 8px;
    font-size: 0.86rem;
    line-height: 1.42;
}

.scheduled-header-actions {
    flex-wrap: nowrap;
}

.campaign-queue-overview {
    grid-template-columns: 1fr;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid #e1e8f0;
}

.campaign-queue-overview article,
.campaign-queue-overview article:nth-child(3) {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr) minmax(66px, auto);
    grid-template-areas:
        "icon label value"
        "icon hint value";
    align-items: center;
    min-height: 66px;
    padding: 12px;
    column-gap: 11px;
    row-gap: 3px;
    border: 1px solid #d7e2ee;
    border-left: 4px solid #64748b;
    border-top-width: 1px;
    background: #ffffff;
    box-shadow: none;
}

.campaign-queue-overview article.primary {
    border-left-color: var(--crm-blue);
    background: #ffffff;
}

.campaign-queue-overview article:nth-child(2) {
    border-left-color: var(--crm-green);
}

.campaign-queue-overview article:nth-child(3) {
    grid-column: auto;
}

.campaign-queue-overview .queue-stat-icon {
    grid-area: icon;
    width: 38px;
    height: 38px;
}

.campaign-queue-overview .queue-stat-label {
    grid-area: label;
    align-self: end;
    min-width: 0;
    color: #52657b;
    font-size: 0.72rem;
    font-weight: 850;
    line-height: 1.18;
}

.campaign-queue-overview strong {
    grid-area: value;
    justify-self: end;
    margin: 0;
    max-width: 132px;
    color: #020617;
    font-size: 1.28rem;
    line-height: 1.05;
    text-align: right;
    overflow-wrap: anywhere;
}

.campaign-queue-overview small {
    grid-area: hint;
    margin: 0;
    color: #607087;
    font-size: 0.78rem;
    font-weight: 700;
    line-height: 1.28;
    overflow-wrap: anywhere;
}

.scheduled-campaign-list {
    gap: 16px;
    padding: 16px;
}

.scheduled-campaign-card {
    border-left-width: 1px;
    background: #ffffff;
}

.scheduled-campaign-card::before {
    width: 4px;
}

.scheduled-card-header {
    padding: 15px 15px 14px 18px;
    border-bottom: 1px solid #e5ebf2;
}

.scheduled-card-title-row h3 {
    font-size: 0.98rem;
}

.scheduled-card-progress-head {
    margin: 14px 16px 7px 18px;
}

.scheduled-campaign-card .campaign-progress {
    height: 9px;
    margin: 0 16px 14px 18px;
}

.scheduled-card-metrics {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin: 0 16px 14px 18px;
    overflow: hidden;
    border: 1px solid #e0e7ef;
    border-radius: 8px;
    background: #ffffff;
}

.scheduled-card-metrics p {
    display: grid;
    min-height: 70px;
    align-content: center;
    gap: 6px;
    margin: 0;
    padding: 12px;
    border: 0;
    border-top: 1px solid #e0e7ef;
    background: #fbfdff;
}

.scheduled-card-metrics p:nth-child(-n + 2) {
    border-top: 0;
}

.scheduled-card-metrics p:nth-child(even) {
    border-left: 1px solid #e0e7ef;
}

.scheduled-card-metrics span {
    min-width: 0;
    color: #64748b;
    font-size: 0.7rem;
    font-weight: 850;
    line-height: 1.15;
    overflow-wrap: anywhere;
}

.scheduled-card-metrics strong {
    margin: 0;
    color: #0f172a;
    font-size: 1.22rem;
    line-height: 1.05;
}

.scheduled-card-timeline {
    grid-template-columns: 1fr;
    margin: 0 16px 14px 18px;
    overflow: hidden;
    border: 1px solid #e0e7ef;
    border-radius: 8px;
}

.scheduled-card-timeline p {
    min-height: 66px;
    padding: 12px;
    background: #ffffff;
}

.scheduled-card-timeline p + p {
    border-top: 1px solid #e0e7ef;
    border-left: 0;
}

.scheduled-card-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    padding: 13px 16px 16px 18px;
}

.scheduled-card-actions .action-btn {
    width: 100%;
    min-width: 0;
    justify-content: center;
}

.scheduled-campaign-card .campaign-recipients summary {
    align-items: flex-start;
}

.scheduled-campaign-card .campaign-recipients summary small {
    max-width: 230px;
}

@media (max-width: 1180px) {
    .campaign-workspace {
        grid-template-columns: 1fr;
    }

    .campaign-queue-panel {
        max-height: none;
    }
}

@media (max-width: 560px) {
    .campaign-queue-overview article,
    .campaign-queue-overview article:nth-child(3) {
        grid-template-columns: 36px minmax(0, 1fr);
        grid-template-areas:
            "icon label"
            "icon value"
            "icon hint";
    }

    .campaign-queue-overview strong {
        justify-self: start;
        max-width: 100%;
        text-align: left;
    }

    .scheduled-card-metrics,
    .scheduled-card-actions {
        grid-template-columns: 1fr;
    }

    .scheduled-card-metrics p:nth-child(2) {
        border-top: 1px solid #e0e7ef;
    }

    .scheduled-card-metrics p:nth-child(even) {
        border-left: 0;
    }
}

.coming-soon-panel {
    display: block;
}

.feature-coming-soon-state {
    position: relative;
    display: grid;
    grid-template-columns: minmax(250px, 0.42fr) minmax(0, 1fr);
    gap: 32px;
    align-items: center;
    min-height: 430px;
    padding: 42px;
    overflow: hidden;
    border: 1px solid #d6e1ed;
    border-radius: 8px;
    background:
        linear-gradient(135deg, rgba(240, 253, 244, 0.96), rgba(248, 250, 252, 0.96) 48%, rgba(239, 246, 255, 0.96)),
        #ffffff;
    box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
}

.feature-coming-soon-state::before {
    content: "";
    position: absolute;
    inset: 0;
    background-image:
        linear-gradient(rgba(148, 163, 184, 0.12) 1px, transparent 1px),
        linear-gradient(90deg, rgba(148, 163, 184, 0.12) 1px, transparent 1px);
    background-size: 34px 34px;
    mask-image: linear-gradient(90deg, rgba(0, 0, 0, 0.2), transparent 62%);
    pointer-events: none;
}

.feature-coming-soon-state > * {
    position: relative;
    z-index: 1;
}

.coming-soon-illustration {
    position: relative;
    min-height: 270px;
    display: grid;
    place-items: center;
}

.coming-soon-card {
    display: grid;
    min-width: 0;
    border: 1px solid #dbe6f0;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 18px 36px rgba(15, 23, 42, 0.12);
}

.coming-soon-card.primary {
    width: min(100%, 270px);
    gap: 13px;
    padding: 24px;
}

.coming-soon-card.primary .app-icon {
    width: 56px;
    height: 56px;
    padding: 13px;
    border-radius: 8px;
    background: #dcfce7;
    color: #047857;
}

.coming-soon-card.primary span {
    display: block;
    height: 13px;
    border-radius: 999px;
    background: #dbeafe;
}

.coming-soon-card.primary span:last-child {
    width: 64%;
    background: #e2e8f0;
}

.coming-soon-card.secondary {
    position: absolute;
    right: 3%;
    bottom: 28px;
    width: 138px;
    min-height: 116px;
    place-items: center;
    padding: 16px;
    color: #7c2d12;
    border-color: #fed7aa;
    background: #fff7ed;
}

.coming-soon-card.secondary .app-icon {
    width: 38px;
    height: 38px;
    padding: 8px;
    border-radius: 8px;
    background: #ffedd5;
}

.coming-soon-card.secondary strong {
    color: #9a3412;
    font-size: 0.78rem;
    font-weight: 900;
    letter-spacing: 0;
}

.coming-soon-progress {
    position: absolute;
    left: 6%;
    bottom: 7px;
    width: min(220px, 72%);
    height: 12px;
    overflow: hidden;
    border: 1px solid #bfdbfe;
    border-radius: 999px;
    background: #eff6ff;
}

.coming-soon-progress span {
    display: block;
    width: 58%;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, #16a34a, #2563eb);
}

.coming-soon-illustration.automation .coming-soon-card.primary .app-icon {
    background: #e0f2fe;
    color: #0369a1;
}

.coming-soon-illustration.automation .coming-soon-progress span {
    background: linear-gradient(90deg, #2563eb, #16a34a);
}

.coming-soon-copy {
    max-width: 660px;
}

.coming-soon-kicker {
    display: inline-flex;
    align-items: center;
    min-height: 30px;
    margin: 0 0 13px;
    padding: 5px 10px;
    border: 1px solid #bbf7d0;
    border-radius: 8px;
    background: #f0fdf4;
    color: #047857;
    font-size: 0.78rem;
    font-weight: 900;
    text-transform: uppercase;
}

.coming-soon-copy h2 {
    margin: 0;
    color: #0f172a;
    font-size: 2rem;
    font-weight: 900;
    line-height: 1.1;
}

.coming-soon-copy p:not(.coming-soon-kicker) {
    margin: 14px 0 0;
    color: #334155;
    font-size: 1rem;
    font-weight: 650;
    line-height: 1.55;
}

.coming-soon-copy small {
    display: block;
    margin-top: 16px;
    color: #64748b;
    font-size: 0.9rem;
    font-weight: 750;
    line-height: 1.45;
}

@media (max-width: 760px) {
    .feature-coming-soon-state {
        grid-template-columns: 1fr;
        gap: 20px;
        min-height: auto;
        padding: 24px;
    }

    .coming-soon-illustration {
        min-height: 230px;
    }

    .coming-soon-card.secondary {
        right: 0;
    }

    .coming-soon-copy h2 {
        font-size: 1.6rem;
    }
}

.inline-coming-soon {
    display: inline-flex;
    align-items: center;
    min-height: 22px;
    margin-left: 6px;
    padding: 2px 7px;
    border-radius: 999px;
    background: #fef3c7;
    color: #92400e;
    font-size: 0.68rem;
    font-style: normal;
    font-weight: 850;
    line-height: 1;
    white-space: nowrap;
}

.soon-nav-badge {
    background: #fef3c7 !important;
    color: #92400e !important;
    font-size: 0.68rem !important;
    font-style: normal;
}

.sidebar-nav button.soon:not(.active) {
    color: #e2e8f0;
}

.campaign-mode-toggle button.disabled {
    opacity: 0.58;
    cursor: not-allowed;
}

.feature-control-group {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
    border: 0;
}

.template-form .feature-control-group:disabled {
    opacity: 0.72;
}

.automation-list.feature-control-group {
    display: grid;
}

.template-form input:disabled,
.template-form select:disabled,
.template-form textarea:disabled,
.automation-list input:disabled,
.automation-list textarea:disabled,
.automation-list button:disabled,
.quick-chat-template input:disabled,
.quick-chat-template select:disabled,
.template-send input:disabled,
.template-send select:disabled,
.primary-btn:disabled,
.secondary-btn:disabled,
.danger-btn:disabled,
.text-btn:disabled {
    cursor: not-allowed;
}

.api-setup-banner {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 16px;
    padding: 18px;
    border: 1px solid #c7d4e3;
    border-left: 4px solid #11823b;
    border-radius: 8px;
    background: #fbfdff;
}

.api-setup-icon {
    display: inline-flex;
    width: 44px;
    height: 44px;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: #dcfce7;
    color: #0f7047;
}

.api-setup-banner h2,
.api-setup-banner p {
    margin: 0;
}

.api-setup-banner h2 {
    color: #0f172a;
    font-size: 1.08rem;
    font-weight: 900;
    line-height: 1.2;
}

.api-setup-banner p:not(.eyebrow) {
    margin-top: 5px;
    color: #52657b;
    font-size: 0.88rem;
    line-height: 1.45;
}

.api-setup-banner > strong {
    align-self: start;
    border-radius: 999px;
    background: #eaf2ff;
    color: #1d5fbf;
    padding: 5px 9px;
    font-size: 0.7rem;
    font-weight: 900;
    text-transform: uppercase;
}

.message-bubble.outbound.api-accepted,
.message-bubble.outbound.accepted {
    border-color: #bfdbfe;
    background: #eff6ff;
    color: #0f172a;
}

.message-bubble.outbound.failed {
    border-color: #fecdd3;
    background: #fff1f2;
}

.message-copy.status-only {
    color: #123a6f;
    font-weight: 900;
    letter-spacing: 0;
}

.message-bubble.outbound.failed .message-copy.status-only {
    color: #9f1239;
}

.delivery-status {
    display: inline-flex;
    align-items: center;
    min-height: 20px;
    border-radius: 999px;
    padding: 2px 8px;
    background: #eef2f7;
    color: #475569;
    font-weight: 850;
}

.delivery-status.accepted,
.chip.accepted,
.chip.awaiting_status {
    background: #eaf2ff;
    color: #1d5fbf;
}

.delivery-status.sent,
.chip.sent {
    background: #e0f2fe;
    color: #0369a1;
}

.delivery-status.delivered,
.chip.delivered,
.chip.read {
    background: #dcfce7;
    color: #166534;
}

.delivery-status.failed {
    background: #ffe4e6;
    color: #9f1239;
}

.scheduled-campaign-card.awaiting_status::before {
    background: #1d5fbf;
}

.campaign-history-list.archive .campaign-row.awaiting_status {
    border-left-color: #1d5fbf;
}

/* Current inbox cleanup: one calm two-pane workspace with contained tools. */
.crm-page-inbox {
    --inbox-pane-height: clamp(620px, calc(100vh - 210px), 860px);
    --inbox-list-width: clamp(340px, 28vw, 430px);
    --inbox-control-height: clamp(158px, 22vh, 230px);
}

.crm-page-inbox .summary-strip {
    display: none;
}

.crm-page-inbox .crm-header {
    padding: 18px 20px;
}

.crm-page-inbox .inbox-layout {
    gap: 12px;
}

.crm-page-inbox .inbox-command-bar {
    min-height: 0;
    padding: 10px 12px;
    border-color: #d7e2ee;
    background: #ffffff;
    box-shadow: none;
}

.crm-page-inbox .inbox-command-bar h2 {
    font-size: 1.05rem;
}

.crm-page-inbox .inbox-command-bar p {
    margin-top: 2px;
    font-size: 0.8rem;
}

.crm-page-inbox .inbox-command-bar .toolbar-actions {
    gap: 7px;
}

.crm-page-inbox .quick-chat-card {
    border-color: #d7e2ee;
    background: #ffffff;
    box-shadow: none;
}

.crm-page-inbox .inbox-workspace-scroll {
    overflow: hidden;
    padding: 0;
    border: 1px solid #cfdbe8;
    border-radius: 8px;
    background: #ffffff;
}

.crm-page-inbox .inbox-workspace {
    width: 100%;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(320px, var(--inbox-list-width)) minmax(0, 1fr);
    gap: 0;
}

.crm-page-inbox .conversation-panel,
.crm-page-inbox .chat-panel {
    height: var(--inbox-pane-height);
    min-height: var(--inbox-pane-height);
    max-height: var(--inbox-pane-height);
    border: 0;
    border-radius: 0;
    box-shadow: none;
}

.crm-page-inbox .conversation-panel {
    grid-template-rows: auto minmax(0, auto) minmax(0, 1fr);
    border-right: 1px solid #d7e2ee;
}

.crm-page-inbox .conversation-panel .panel-heading {
    min-height: 54px;
    padding: 10px 12px;
    background: #ffffff;
}

.crm-page-inbox .conversation-controls-scroll {
    max-height: var(--inbox-control-height);
    overflow-y: auto;
    border-bottom: 1px solid #d7e2ee;
    background: #f8fafc;
}

.crm-page-inbox .filter-stack {
    padding: 9px 10px;
    gap: 7px;
    background: #f8fafc;
}

.crm-page-inbox .filter-stack input,
.crm-page-inbox .filter-stack select {
    min-height: 36px;
}

.crm-page-inbox .bulk-send-drawer .bulk-send-card {
    padding: 9px 10px 11px;
}

.crm-page-inbox .bulk-send-card textarea {
    min-height: 56px;
}

.crm-page-inbox .conversation-list {
    padding: 8px;
    background: #f5f7fa;
}

.crm-page-inbox .conversation-list .conversation-row {
    gap: 7px;
    margin-bottom: 7px;
}

.crm-page-inbox .conversation-select,
.crm-page-inbox .conversation-list .conversation-row .conversation-item {
    min-height: 74px;
    border-color: #d7e2ee;
    background: #ffffff;
}

.crm-page-inbox .conversation-select {
    width: 28px;
}

.crm-page-inbox .conversation-list .conversation-row .conversation-item {
    padding: 8px 9px;
}

.crm-page-inbox .conversation-list .chip-row {
    margin-top: 5px;
}

.crm-page-inbox .chat-header {
    min-height: 64px;
    padding: 10px 14px;
}

.crm-page-inbox .chat-title .avatar.large {
    width: 42px;
    height: 42px;
    flex-basis: 42px;
}

.crm-page-inbox .chat-title h2 {
    font-size: 1rem;
}

.crm-page-inbox .chat-title p {
    font-size: 0.8rem;
}

.crm-page-inbox .chat-triage-bar {
    gap: 8px;
    padding: 9px 12px;
}

.crm-page-inbox .inline-triage-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 7px;
}

.crm-page-inbox .inline-triage-grid input,
.crm-page-inbox .inline-triage-grid select {
    min-height: 34px;
}

.crm-page-inbox .chat-context-grid {
    max-height: 210px;
    overflow-y: auto;
    padding: 9px 12px;
}

.crm-page-inbox .chat-workbench,
.crm-page-inbox .chat-thread {
    min-height: 0;
}

.crm-page-inbox .message-list {
    padding: 16px 18px;
    background: #f6f8fb;
}

.crm-page-inbox .message-bubble {
    max-width: min(76%, 720px);
    box-shadow: none;
}

.crm-page-inbox .quick-replies {
    padding: 8px 12px;
}

.crm-page-inbox .quick-replies button {
    min-height: 32px;
    padding: 6px 10px;
    font-size: 0.78rem;
}

.crm-page-inbox .composer {
    grid-template-columns: minmax(0, 1fr) 116px;
    gap: 10px;
    padding: 10px 12px;
}

.crm-page-inbox .composer-shell textarea {
    min-height: 54px;
    max-height: 104px;
}

@media (max-width: 1180px) {
    .crm-page-inbox {
        --inbox-list-width: clamp(310px, 34vw, 380px);
        --inbox-control-height: 190px;
    }

    .crm-page-inbox .inline-triage-grid,
    .crm-page-inbox .chat-context-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 840px) {
    .crm-page-inbox {
        --inbox-pane-height: 620px;
    }

    .crm-page-inbox .inbox-workspace {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .conversation-panel {
        height: 390px;
        min-height: 390px;
        max-height: 390px;
        border-right: 0;
        border-bottom: 1px solid #d7e2ee;
    }

    .crm-page-inbox .chat-panel {
        height: var(--inbox-pane-height);
        min-height: var(--inbox-pane-height);
    }
}

@media (max-width: 560px) {
    .crm-page-inbox {
        --inbox-pane-height: 600px;
        --inbox-control-height: 180px;
    }

    .crm-page-inbox .inbox-command-bar,
    .crm-page-inbox .chat-header {
        align-items: stretch;
    }

    .crm-page-inbox .inline-triage-grid,
    .crm-page-inbox .chat-context-grid {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .conversation-panel {
        height: 360px;
        min-height: 360px;
        max-height: 360px;
    }

    .crm-page-inbox .message-bubble {
        max-width: 92%;
    }

    .crm-page-inbox .composer {
        grid-template-columns: 1fr;
    }
}

@media (max-width: 720px) {
    .api-setup-banner {
        grid-template-columns: auto minmax(0, 1fr);
    }

    .api-setup-banner > strong {
        grid-column: 1 / -1;
        justify-self: start;
    }
}

/* Inbox refresh: denser workbench, visible readiness, and clearer template sending. */
.crm-page-inbox .inbox-command-bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
}

.crm-page-inbox .inbox-command-copy {
    display: grid;
    gap: 6px;
    min-width: 0;
}

.crm-page-inbox .inbox-metric-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.crm-page-inbox .inbox-metric-pill {
    min-height: 30px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    border: 1px solid #d7e2ee;
    border-radius: 999px;
    background: #f8fafc;
    color: #475569;
    font-size: 0.76rem;
    font-weight: 800;
}

.crm-page-inbox .inbox-metric-pill .app-icon {
    width: 14px;
    height: 14px;
}

.crm-page-inbox .inbox-metric-pill strong {
    color: #0f172a;
    font-size: 0.82rem;
}

.crm-page-inbox .inbox-metric-pill small {
    color: inherit;
    font: inherit;
}

.crm-page-inbox .inbox-metric-pill.green {
    border-color: #bbf7d0;
    background: #f0fdf4;
    color: #166534;
}

.crm-page-inbox .inbox-metric-pill.amber {
    border-color: #fed7aa;
    background: #fff7ed;
    color: #9a3412;
}

.crm-page-inbox .inbox-metric-pill.blue {
    border-color: #bfdbfe;
    background: #eff6ff;
    color: #1d4ed8;
}

.crm-page-inbox .conversation-panel .panel-heading {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
}

.crm-page-inbox .unread-filter-toggle {
    position: relative;
    width: 38px;
    min-width: 38px;
    min-height: 38px;
}

.crm-page-inbox .unread-filter-toggle.active {
    border-color: #12804f;
    background: #eef9f3;
    color: #12804f;
}

.crm-page-inbox .unread-filter-toggle span {
    position: absolute;
    top: -6px;
    right: -6px;
    min-width: 18px;
    height: 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 5px;
    border: 2px solid #ffffff;
    border-radius: 999px;
    background: #dc2626;
    color: #ffffff;
    font-size: 0.68rem;
    font-weight: 900;
}

.crm-page-inbox .conversation-list .conversation-row.selected .conversation-select {
    border-color: #12804f;
    background: #eef9f3;
}

.crm-page-inbox .conversation-time-stack {
    display: grid;
    justify-items: end;
    gap: 4px;
    flex: 0 0 auto;
}

.crm-page-inbox .conversation-time-stack em {
    min-width: 20px;
    height: 20px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 6px;
    border-radius: 999px;
    background: #12804f;
    color: #ffffff;
    font-size: 0.68rem;
    font-style: normal;
    font-weight: 900;
}

.crm-page-inbox .quick-chat-template {
    grid-template-columns: minmax(210px, 1.35fr) minmax(190px, 1fr) 96px minmax(190px, 1fr) minmax(170px, 0.9fr) minmax(132px, auto);
    align-items: end;
}

.template-inline-status {
    min-height: 38px;
    display: flex;
    align-items: center;
    padding: 7px 9px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #f8fafc;
    color: #64748b;
    font-size: 0.76rem;
    font-weight: 800;
    line-height: 1.25;
}

.template-inline-status.ready {
    border-color: #bbf7d0;
    background: #f0fdf4;
    color: #166534;
}

.template-inline-status.warning {
    border-color: #fed7aa;
    background: #fff7ed;
    color: #9a3412;
}

.crm-page-inbox .chat-context-grid {
    display: grid;
    grid-template-columns: minmax(320px, 1.05fr) minmax(280px, 0.95fr);
    align-items: stretch;
}

.crm-page-inbox .template-send-card {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
}

.template-send-fields {
    display: grid;
    grid-template-columns: minmax(190px, 1fr) 102px minmax(180px, 0.95fr);
    gap: 8px;
    align-items: end;
}

.template-send-fields label {
    min-width: 0;
    display: grid;
    gap: 4px;
}

.template-send-fields label span {
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 850;
}

.template-preview-card {
    display: grid;
    gap: 7px;
    padding: 10px;
    border: 1px solid #d7e2ee;
    border-radius: 8px;
    background: #f8fafc;
}

.template-preview-card > div {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    min-width: 0;
}

.template-preview-card strong,
.template-preview-card span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.template-preview-card strong {
    color: #0f172a;
    font-size: 0.86rem;
    font-weight: 850;
}

.template-preview-card span {
    color: #64748b;
    font-size: 0.76rem;
    font-weight: 800;
}

.template-preview-card p {
    margin: 0;
    color: #334155;
    font-size: 0.84rem;
    line-height: 1.38;
    overflow-wrap: anywhere;
}

.template-send-status {
    display: inline-flex;
    width: fit-content;
    max-width: 100%;
    padding: 4px 7px;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 900;
    line-height: 1.2;
}

.template-send-status.ready {
    background: #dcfce7;
    color: #166534;
}

.template-send-status.warning {
    background: #ffedd5;
    color: #9a3412;
}

.template-send-actions {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
}

.template-send-actions .action-btn {
    min-height: 38px;
}

@media (max-width: 1180px) {
    .crm-page-inbox .quick-chat-template,
    .template-send-fields,
    .crm-page-inbox .chat-context-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .crm-page-inbox .quick-chat-template-copy,
    .template-inline-status,
    .template-preview-card,
    .template-send-actions {
        grid-column: 1 / -1;
    }
}

@media (max-width: 720px) {
    .crm-page-inbox .inbox-command-bar,
    .crm-page-inbox .quick-chat-template,
    .template-send-fields,
    .crm-page-inbox .chat-context-grid {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .inbox-command-bar .toolbar-actions,
    .template-send-actions {
        justify-content: stretch;
    }

    .crm-page-inbox .inbox-command-bar .toolbar-actions > *,
    .template-send-actions > * {
        flex: 1 1 auto;
    }
}

/* Client-ready polish: final visual layer for handoff-quality CRM screens. */
.sidebar-top .sidebar-brand {
    grid-template-columns: 40px minmax(0, 1fr);
    gap: 9px;
    padding: 6px;
}

.sidebar-top .brand-mark {
    width: 40px;
    height: 40px;
}

.sidebar-brand strong {
    font-size: 0.92rem;
    letter-spacing: 0;
}

.sidebar-brand small {
    font-size: 0.72rem;
}

.crm-header .subtitle {
    max-width: 860px;
    margin: 8px 0 0;
    color: #526174;
    font-size: 0.95rem;
    font-weight: 560;
    line-height: 1.5;
}

.metric-icon {
    width: 42px;
    height: 42px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: #ecfdf5;
    color: #0f7a4d;
}

.contact-overview-grid,
.analytics-command-center,
.analytics-insight-grid {
    display: grid;
    gap: 12px;
    margin-bottom: 16px;
}

.contact-overview-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
}

.contact-overview-card,
.analytics-command-center .analytics-card,
.analytics-insight-card,
.contact-studio {
    border: 1px solid #d8e2ed;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 10px 26px rgba(15, 23, 42, 0.045);
}

.contact-overview-card,
.analytics-command-center .analytics-card {
    min-width: 0;
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    padding: 14px;
}

.contact-overview-card p,
.contact-overview-card strong,
.contact-overview-card small,
.analytics-command-center .analytics-card p,
.analytics-command-center .analytics-card strong,
.analytics-command-center .analytics-card small {
    display: block;
    min-width: 0;
    margin: 0;
}

.contact-overview-card p,
.analytics-command-center .analytics-card p,
.analytics-insight-card span {
    color: #64748b;
    font-size: 0.74rem;
    font-weight: 850;
    letter-spacing: 0;
    line-height: 1.25;
    text-transform: uppercase;
}

.contact-overview-card strong,
.analytics-command-center .analytics-card strong {
    margin-top: 4px;
    color: #0f172a;
    font-size: 1.42rem;
    font-weight: 920;
    line-height: 1.08;
}

.contact-overview-card small,
.analytics-command-center .analytics-card small,
.analytics-insight-card p {
    margin-top: 5px;
    color: #64748b;
    font-size: 0.8rem;
    font-weight: 600;
    line-height: 1.35;
}

.contact-overview-card.success .metric-icon,
.analytics-command-center .analytics-card.success .metric-icon,
.analytics-insight-card.success {
    border-color: #bbf7d0;
    background: #f0fdf4;
}

.contact-overview-card.warning .metric-icon,
.analytics-command-center .analytics-card.warning .metric-icon,
.analytics-insight-card.warning {
    border-color: #fed7aa;
    background: #fff7ed;
    color: #9a3412;
}

.contact-overview-card.danger .metric-icon,
.analytics-command-center .analytics-card.danger .metric-icon,
.analytics-insight-card.danger {
    border-color: #fecdd3;
    background: #fff1f2;
    color: #9f1239;
}

.contact-overview-card.blue .metric-icon,
.analytics-command-center .analytics-card.blue .metric-icon {
    border-color: #bfdbfe;
    background: #eff6ff;
    color: #1d4ed8;
}

.contact-overview-card.neutral .metric-icon,
.analytics-command-center .analytics-card.neutral .metric-icon {
    background: #f1f5f9;
    color: #475569;
}

.contact-studio {
    display: grid;
    grid-template-columns: minmax(210px, 0.28fr) minmax(0, 1fr);
    gap: 16px;
    align-items: stretch;
    margin-bottom: 14px;
    padding: 16px;
    background:
        linear-gradient(135deg, rgba(236, 253, 245, 0.64), rgba(239, 246, 255, 0.46)),
        #ffffff;
}

.contact-studio-copy {
    min-width: 0;
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr);
    gap: 12px;
    align-items: start;
    padding: 12px;
    border: 1px solid #dbe6f0;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.78);
}

.contact-studio-copy strong,
.contact-studio-copy small {
    display: block;
}

.contact-studio-copy strong {
    color: #0f172a;
    font-size: 0.96rem;
    font-weight: 900;
}

.contact-studio-copy small {
    margin-top: 5px;
    color: #64748b;
    font-size: 0.82rem;
    font-weight: 650;
    line-height: 1.4;
}

.contact-studio .contact-editor {
    grid-template-columns: repeat(5, minmax(118px, 1fr)) minmax(150px, auto);
    align-items: end;
    gap: 10px;
    margin: 0;
}

.contact-studio .contact-editor label {
    min-width: 0;
    display: grid;
    gap: 6px;
}

.contact-editor-actions {
    display: grid;
    grid-template-columns: minmax(78px, 1fr) minmax(70px, 0.8fr);
    gap: 8px;
}

.contact-editor-actions .primary-btn,
.contact-editor-actions .secondary-btn {
    justify-content: center;
    min-height: 42px;
}

.contact-filters {
    align-items: center;
    border: 1px solid #d8e2ed;
    border-radius: 8px;
    background: #ffffff;
    padding: 10px;
}

.contact-person-cell {
    min-width: 220px;
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
}

.avatar.small {
    width: 36px;
    height: 36px;
    flex-basis: 36px;
    font-size: 0.78rem;
}

.contact-person-cell strong,
.contact-person-cell small {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.contact-person-cell strong {
    color: #0f172a;
    font-weight: 850;
}

.contact-person-cell small,
.muted-value {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 650;
}

.table-chip-row {
    min-width: 180px;
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
}

.chip.neutral {
    background: #f1f5f9;
    color: #475569;
}

.polished-empty {
    display: grid;
    place-items: center;
    gap: 8px;
    border: 1px dashed #cbd5e1;
    background: #fbfdff;
    text-align: center;
}

.polished-empty .app-icon {
    width: 34px;
    height: 34px;
    color: #0f7a4d;
}

.polished-empty strong {
    color: #0f172a;
    font-size: 1rem;
}

.polished-empty small {
    max-width: 520px;
    color: #64748b;
    font-size: 0.9rem;
    font-weight: 650;
    line-height: 1.45;
}

.analytics-toolbar {
    align-items: center;
}

.analytics-command-center {
    grid-template-columns: repeat(4, minmax(0, 1fr));
}

.analytics-insight-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-bottom: 0;
}

.analytics-insight-card {
    min-height: 118px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 14px;
    border-left: 4px solid #94a3b8;
}

.analytics-insight-card.primary {
    border-left-color: #2563eb;
}

.analytics-insight-card.success {
    border-left-color: #16a34a;
}

.analytics-insight-card.warning {
    border-left-color: #f59e0b;
}

.analytics-insight-card.danger {
    border-left-color: #be123c;
}

.analytics-insight-card strong {
    display: block;
    margin-top: 7px;
    color: #0f172a;
    font-size: 1.24rem;
    font-weight: 900;
    line-height: 1.12;
}

.analytics-insight-card p {
    margin-bottom: 0;
}

@media (max-width: 1280px) {
    .contact-overview-grid,
    .analytics-command-center,
    .analytics-insight-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .contact-studio {
        grid-template-columns: 1fr;
    }

    .contact-studio .contact-editor {
        grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .contact-editor-actions {
        grid-column: 1 / -1;
        justify-content: end;
        grid-template-columns: 130px 100px;
    }
}

@media (max-width: 760px) {
    .contact-overview-grid,
    .analytics-command-center,
    .analytics-insight-grid,
    .contact-studio .contact-editor,
    .contact-filters {
        grid-template-columns: 1fr;
    }

    .contact-editor-actions {
        grid-template-columns: 1fr;
    }

    .analytics-toolbar,
    .limits-toolbar {
        align-items: stretch;
    }
}

/* Executive CRM polish: final layer for a cleaner client-facing workspace. */
.crm-shell {
    --crm-bg: #f3f6fa;
    --crm-surface: #ffffff;
    --crm-raised: #fbfcfe;
    --crm-border: #d5dfeb;
    --crm-border-soft: #e7edf4;
    --crm-text: #101827;
    --crm-muted: #65758a;
    --crm-muted-strong: #344256;
    --crm-green: #0d7a50;
    --crm-green-dark: #07543a;
    --crm-blue: #2563b8;
    --crm-amber: #b15b05;
    --crm-red: #b4233c;
    --crm-ink: #253143;
    --crm-shadow: 0 18px 44px rgba(27, 39, 57, 0.08);
    --crm-shadow-soft: 0 8px 22px rgba(27, 39, 57, 0.055);
    min-height: 100vh;
    background:
        linear-gradient(180deg, #f7fafc 0%, #eef4f8 42%, #f6f8fb 100%),
        var(--crm-bg);
    color: var(--crm-text);
}

.crm-page {
    width: min(1560px, calc(100vw - 28px));
    padding: 24px clamp(16px, 2vw, 32px) 44px;
}

.crm-header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 18px;
    padding: 22px;
    border: 1px solid #c9d8e7;
    background:
        linear-gradient(135deg, rgba(255, 255, 255, 0.98) 0%, rgba(242, 250, 246, 0.94) 48%, rgba(240, 246, 252, 0.96) 100%);
    box-shadow: var(--crm-shadow-soft);
}

.crm-header h1 {
    margin: 4px 0 0;
    color: #0d1726;
    font-size: 2rem;
    font-weight: 850;
    line-height: 1.08;
}

.crm-header .eyebrow,
.campaign-hero .eyebrow.inline,
.scheduled-campaigns-header .eyebrow.inline {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    color: var(--crm-green-dark);
    font-size: 0.72rem;
    font-weight: 850;
}

.crm-header .subtitle {
    max-width: 920px;
    color: #526175;
    font-size: 0.94rem;
    line-height: 1.48;
}

.header-facts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
}

.header-facts span {
    min-height: 34px;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    border: 1px solid #d7e3ef;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.82);
    color: #4d5f75;
    padding: 6px 10px;
    font-size: 0.8rem;
    font-weight: 700;
}

.header-facts strong {
    color: #101827;
    font-size: 0.95rem;
}

.header-status {
    align-items: stretch;
}

.live-pill,
.status-box,
.sync-status,
.queue-health-pill {
    border-radius: 8px;
    box-shadow: none;
}

.status-box {
    min-width: 244px;
    border-color: #bce7cb;
    background: #f0fdf5;
}

.status-box .status-label {
    margin: 0;
    color: #0d1726;
    font-size: 0.95rem;
    font-weight: 850;
}

.status-box .status-detail {
    margin: 2px 0 0;
    color: #5a6b80;
    font-size: 0.78rem;
    font-weight: 650;
}

.notice,
.live-toast {
    border-radius: 8px;
    box-shadow: var(--crm-shadow-soft);
}

.summary-strip {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin: 14px 0 18px;
}

.summary-card {
    min-height: 96px;
    grid-template-columns: 48px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    border: 1px solid var(--crm-border);
    border-left: 4px solid #94a3b8;
    border-radius: 8px;
    background: linear-gradient(180deg, #ffffff 0%, #fbfdff 100%);
    box-shadow: var(--crm-shadow-soft);
    padding: 14px;
}

.summary-card.green {
    border-left-color: var(--crm-green);
}

.summary-card.amber {
    border-left-color: var(--crm-amber);
}

.summary-card.blue {
    border-left-color: var(--crm-blue);
}

.summary-card.ink {
    border-left-color: var(--crm-ink);
}

.summary-card > span {
    width: 44px;
    height: 44px;
    border-radius: 8px;
    background: #edf7f1;
    color: var(--crm-green);
}

.summary-card.amber > span {
    background: #fff7e6;
    color: var(--crm-amber);
}

.summary-card.blue > span {
    background: #eef5ff;
    color: var(--crm-blue);
}

.summary-card.ink > span {
    background: #eef2f7;
    color: var(--crm-ink);
}

.summary-card p,
.summary-card strong,
.summary-card small {
    display: block;
    margin: 0;
    min-width: 0;
}

.summary-card p {
    color: #5c6f86;
    font-size: 0.72rem;
    font-weight: 850;
    line-height: 1.24;
    text-transform: uppercase;
}

.summary-card strong {
    margin-top: 4px;
    color: #0d1726;
    font-size: 1.48rem;
    font-weight: 900;
    line-height: 1.02;
}

.summary-card small {
    margin-top: 5px;
    color: #69798d;
    font-size: 0.78rem;
    font-weight: 620;
    line-height: 1.28;
}

.panel,
.professional-surface,
.conversation-panel,
.chat-panel,
.usage-panel,
.quick-chat-card,
.inbox-command-bar,
.contact-studio,
.template-library,
.template-form,
.campaign-control-panel,
.campaign-queue-panel {
    border: 1px solid var(--crm-border);
    border-radius: 8px;
    background: var(--crm-surface);
    box-shadow: var(--crm-shadow-soft);
}

.panel {
    padding: 20px;
}

.section-toolbar h2,
.inbox-command-bar h2,
.scheduled-campaigns-header h2,
.campaign-hero h2,
.coming-soon-copy h2 {
    color: #0d1726;
    font-weight: 850;
    line-height: 1.14;
}

.section-toolbar p,
.inbox-command-bar p,
.scheduled-campaigns-header p:not(.eyebrow) {
    color: #607189;
    font-weight: 610;
    line-height: 1.45;
}

input,
select,
textarea {
    min-height: 42px;
    border-color: #c8d5e3;
    border-radius: 8px;
    color: #101827;
    font-weight: 560;
}

textarea {
    line-height: 1.45;
}

input:focus,
select:focus,
textarea:focus {
    border-color: var(--crm-green);
    box-shadow: 0 0 0 3px rgba(13, 122, 80, 0.14);
}

.primary-btn,
.secondary-btn,
.danger-btn,
.text-btn,
.quick-replies button,
.sidebar-nav button {
    border-radius: 8px;
    font-weight: 760;
}

.primary-btn {
    background: linear-gradient(135deg, #0d7a50 0%, #0f6f63 100%);
    box-shadow: 0 10px 20px rgba(13, 122, 80, 0.16);
}

.secondary-btn {
    border: 1px solid #c8d5e3;
    background: #ffffff;
    color: #253143;
}

.danger-btn {
    background: #b4233c;
}

.icon-btn {
    width: 40px;
    min-width: 40px;
    min-height: 40px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
}

.action-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
}

.crm-sidebar {
    background:
        linear-gradient(180deg, #101827 0%, #122033 50%, #063b32 100%);
    box-shadow: 10px 0 32px rgba(15, 23, 42, 0.12);
}

.sidebar-brand strong {
    color: #ffffff;
    font-weight: 850;
}

.sidebar-brand small,
.sidebar-status small {
    color: #a8b6c8;
}

.sidebar-nav {
    gap: 6px;
}

.sidebar-nav button {
    min-height: 46px;
    border: 1px solid transparent;
    color: #d3dce8;
}

.sidebar-nav button:hover {
    border-color: rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.06);
    color: #ffffff;
}

.sidebar-nav button.active {
    border-color: rgba(187, 247, 208, 0.9);
    background: #ffffff;
    color: var(--crm-green-dark);
}

.sidebar-status {
    border: 1px solid rgba(203, 213, 225, 0.18);
    border-radius: 8px;
    background: rgba(15, 23, 42, 0.48);
}

.setup-grid {
    grid-template-columns: minmax(0, 1fr) minmax(360px, 0.36fr);
    gap: 18px;
    align-items: start;
}

.setup-main,
.setup-side {
    min-width: 0;
}

.api-setup-banner {
    min-height: 138px;
    border: 1px solid #c9ddec;
    background:
        linear-gradient(135deg, rgba(255, 255, 255, 0.98) 0%, rgba(240, 253, 244, 0.82) 48%, rgba(239, 246, 255, 0.96) 100%);
    box-shadow: var(--crm-shadow-soft);
}

.api-setup-banner h2 {
    color: #0d1726;
    font-size: 1.36rem;
    font-weight: 880;
}

.api-setup-banner > strong {
    border: 1px solid #bce7cb;
    background: #ecfdf5;
    color: var(--crm-green-dark);
}

.setup-side {
    position: sticky;
    top: 22px;
    padding: 18px;
}

.setup-side > h3,
.webhook-health-head h3,
.account-name-head h3,
.profile-photo-box h3,
.test-message-box h3 {
    margin: 0;
    color: #0d1726;
    font-size: 0.95rem;
    font-weight: 850;
}

.status-list {
    gap: 8px;
}

.status-list p,
.profile-facts p {
    min-height: 42px;
    display: grid;
    grid-template-columns: minmax(96px, 0.5fr) minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    border: 1px solid var(--crm-border-soft);
    border-radius: 8px;
    background: #fbfcfe;
    padding: 9px 10px;
}

.status-list strong,
.profile-facts strong {
    color: #172033;
    font-size: 0.82rem;
    font-weight: 760;
}

.webhook-status-row {
    grid-template-columns: minmax(96px, 0.5fr) minmax(0, 1fr) 34px !important;
}

.ngrok-tunnel-box,
.webhook-health-box,
.account-name-box,
.profile-photo-box,
.test-message-box {
    border-top-color: var(--crm-border);
}

.inbox-command-bar {
    padding: 16px;
    margin-bottom: 14px;
}

.inbox-metric-row {
    gap: 8px;
}

.inbox-metric-pill {
    border: 1px solid #d6e1ed;
    background: #ffffff;
}

.crm-page-inbox .inbox-workspace {
    gap: 14px;
}

.crm-page-inbox .conversation-panel,
.crm-page-inbox .chat-panel {
    overflow: hidden;
}

.crm-page-inbox .conversation-panel .panel-heading {
    min-height: 64px;
    border-bottom: 1px solid var(--crm-border-soft);
    padding-bottom: 12px;
}

.conversation-filter-drawer,
.bulk-send-drawer,
.chat-context-drawer {
    border: 1px solid var(--crm-border-soft);
    border-radius: 8px;
    background: #fbfcfe;
}

.conversation-filter-drawer > summary,
.bulk-send-drawer > summary,
.chat-context-drawer > summary {
    min-height: 42px;
    padding: 9px 11px;
    color: #26354a;
    font-weight: 780;
}

.conversation-list .conversation-row {
    gap: 8px;
}

.conversation-list .conversation-item {
    border-color: var(--crm-border-soft);
    background: #ffffff;
    box-shadow: none;
}

.conversation-list .conversation-item:hover {
    border-color: #c4d6e8;
    background: #f8fbff;
}

.conversation-list .conversation-item.active {
    border-color: #8bd8aa;
    background: #f0fdf5;
    box-shadow: inset 4px 0 0 var(--crm-green);
}

.chat-header {
    background: #ffffff;
}

.chat-triage-bar {
    border-top: 1px solid var(--crm-border-soft);
    border-bottom: 1px solid var(--crm-border-soft);
    background: #f8fafc;
}

.chat-context-grid,
.inline-triage-grid {
    gap: 10px;
}

.detail-card,
.team-notes,
.template-send-card {
    border: 1px solid var(--crm-border-soft);
    border-radius: 8px;
    background: #ffffff;
}

.message-list {
    background:
        linear-gradient(135deg, rgba(255, 255, 255, 0.72), rgba(248, 250, 252, 0.58)),
        repeating-linear-gradient(135deg, rgba(37, 99, 184, 0.035) 0 12px, transparent 12px 24px),
        #eef4f8;
}

.message-bubble {
    border-color: #d6e1eb;
    background: #ffffff;
}

.message-bubble.outbound {
    border-color: #9ee6b8;
    background: #dcfce7;
}

.quick-replies button {
    border: 1px solid #bfdbfe;
    background: #eff6ff;
}

.composer {
    border-top-color: var(--crm-border-soft);
}

.contact-overview-card,
.analytics-command-center .analytics-card,
.analytics-insight-card,
.template-row,
.scheduled-campaign-card,
.campaign-row,
.campaign-workflow-section,
.campaign-source-panel,
.campaign-contact-picker,
.campaign-preview-panel,
.campaign-media-panel,
.campaign-review-summary article,
.campaign-launch-checklist {
    border-color: var(--crm-border);
    box-shadow: var(--crm-shadow-soft);
}

.contact-studio {
    background:
        linear-gradient(135deg, rgba(240, 253, 244, 0.58), rgba(239, 246, 255, 0.42)),
        #ffffff;
}

.contact-filters {
    border-color: var(--crm-border);
    box-shadow: var(--crm-shadow-soft);
}

.table-wrap {
    border-color: var(--crm-border);
    box-shadow: var(--crm-shadow-soft);
}

thead th {
    background: #f4f7fb;
    color: #516176;
    font-weight: 850;
}

tbody tr:hover {
    background: #f8fbff;
}

.campaigns-grid {
    grid-template-columns: minmax(500px, 1fr) minmax(430px, 0.82fr);
    gap: 20px;
}

.campaign-control-panel,
.campaign-queue-panel {
    padding: 16px;
}

.campaign-hero {
    border-color: #d2e1ef;
    background:
        linear-gradient(135deg, #ffffff 0%, #f7fbff 50%, #eef9f3 100%);
}

.campaign-hero h2 {
    font-size: 1.48rem;
}

.campaign-hero-metrics span,
.campaign-insights article,
.campaign-queue-overview article,
.campaign-review-summary article {
    border-radius: 8px;
}

.campaign-workflow-section {
    padding: 16px;
    background: #fbfcfe;
}

.campaign-section-index {
    background: #0f1d2e;
}

.campaign-delivery-panel,
.campaign-preview-panel,
.campaign-source-panel,
.campaign-contact-picker,
.campaign-review-panel {
    border-color: var(--crm-border);
}

.campaign-mode-toggle button {
    border-color: #cbd9e7;
}

.campaign-mode-toggle button.active {
    border-color: #86d7a7;
    background: #eefbf4;
}

.campaign-submit {
    min-height: 52px;
}

.scheduled-campaign-card {
    border-left-width: 4px;
    background: #ffffff;
}

.scheduled-card-icon,
.queue-stat-icon,
.metric-icon {
    border-radius: 8px;
}

.campaign-archive-block > summary {
    border-color: var(--crm-border);
    background: #fbfcfe;
}

.template-library,
.template-form {
    padding: 16px;
}

.template-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(120px, auto);
    align-items: start;
}

.template-row-header {
    min-width: 0;
}

.template-row-header p {
    color: #53647a;
    line-height: 1.45;
}

.template-stats article {
    border-color: var(--crm-border);
    background: #fbfcfe;
}

.template-preview-panel {
    border-color: var(--crm-border);
}

.feature-coming-soon-state {
    border: 1px solid var(--crm-border);
    border-radius: 8px;
    background:
        linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 252, 0.95));
    box-shadow: var(--crm-shadow-soft);
}

.analytics-command-center,
.analytics-insight-grid,
.contact-overview-grid,
.limit-health-strip,
.limits-panel .limit-overview-grid {
    gap: 12px;
}

.analytics-command-center .analytics-card,
.contact-overview-card {
    min-height: 112px;
}

.analytics-command-center .analytics-card strong,
.contact-overview-card strong {
    font-size: 1.34rem;
}

.analytics-insight-card {
    background: #ffffff;
}

.limits-panel .limit-overview-grid,
.limit-health-strip {
    grid-template-columns: repeat(4, minmax(0, 1fr));
}

.limit-health-card,
.limit-card,
.usage-panel {
    border-color: var(--crm-border);
    box-shadow: var(--crm-shadow-soft);
}

.parameter-row {
    grid-template-columns: minmax(150px, 0.46fr) minmax(0, 1fr);
}

.empty-state {
    border-color: #c6d3e2;
    background: #fbfdff;
    color: #62748a;
}

@media (max-width: 1280px) {
    .summary-strip,
    .limits-panel .limit-overview-grid,
    .limit-health-strip {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .campaigns-grid,
    .setup-grid {
        grid-template-columns: 1fr;
    }

    .setup-side {
        position: static;
    }
}

@media (max-width: 760px) {
    .crm-page {
        width: min(100vw - 20px, 100%);
        padding: 14px 10px 28px;
    }

    .crm-header {
        grid-template-columns: 1fr;
        padding: 18px;
    }

    .crm-header h1 {
        font-size: 1.62rem;
    }

    .summary-strip,
    .limits-panel .limit-overview-grid,
    .limit-health-strip,
    .campaign-review-summary,
    .template-row {
        grid-template-columns: 1fr;
    }

    .summary-card {
        min-height: 86px;
    }

    .status-box,
    .live-pill,
    .sync-status,
    .toolbar-actions > *,
    .header-actions > * {
        width: 100%;
    }

    .status-list p,
    .webhook-status-row {
        grid-template-columns: 1fr !important;
    }

    .webhook-status-row button {
        justify-self: end;
    }

    .campaign-control-panel,
    .campaign-queue-panel,
    .template-library,
    .template-form {
        padding: 14px;
    }
}

/* Professional CRM refinement: final overrides for the WhatsApp workspace. */
.crm-shell {
    --crm-bg: #f4f7fb;
    --crm-surface: #ffffff;
    --crm-raised: #f9fbfd;
    --crm-border: #cbd8e6;
    --crm-border-soft: #e3ebf3;
    --crm-text: #0f172a;
    --crm-muted: #5f7085;
    --crm-green: #08764b;
    --crm-green-soft: #ecfdf3;
    --crm-blue: #245db5;
    --crm-blue-soft: #eef5ff;
    --crm-amber: #a95408;
    --crm-amber-soft: #fff7e6;
    --crm-shadow-soft: 0 10px 28px rgba(18, 28, 45, 0.07);
    background: var(--crm-bg);
}

.crm-page {
    width: min(1580px, calc(100vw - 32px));
}

.crm-header {
    border-color: var(--crm-border);
    background: #ffffff;
    box-shadow: var(--crm-shadow-soft);
}

.crm-header h1 {
    font-size: 2rem;
    font-weight: 860;
}

.crm-header .subtitle {
    max-width: 880px;
    color: var(--crm-muted);
}

.header-facts span {
    border-color: var(--crm-border-soft);
    background: var(--crm-raised);
    color: #425268;
    font-variant-numeric: tabular-nums;
}

.header-facts strong {
    min-width: 2ch;
    color: var(--crm-text);
    text-align: right;
}

.live-pill {
    border: 1px solid var(--crm-border-soft);
    background: #ffffff;
}

.status-box {
    border-color: #b6e3c8;
    background: var(--crm-green-soft);
}

.summary-card {
    border-color: var(--crm-border);
    background: #ffffff;
}

.summary-card strong,
.inbox-metric-pill strong,
.conversation-time-stack em {
    font-variant-numeric: tabular-nums;
}

.primary-btn {
    background: #08764b;
    box-shadow: 0 8px 18px rgba(8, 118, 75, 0.16);
}

.primary-btn:hover:not(:disabled) {
    background: #06633f;
}

.secondary-btn {
    border-color: var(--crm-border);
    background: #ffffff;
}

.secondary-btn:hover:not(:disabled) {
    border-color: #aebfd0;
    background: #f7fafc;
}

.crm-page-inbox {
    --inbox-pane-height: clamp(650px, calc(100vh - 196px), 900px);
    --inbox-list-width: clamp(360px, 28vw, 440px);
}

.crm-page-inbox .crm-header {
    margin-bottom: 12px;
}

.crm-page-inbox .inbox-command-bar {
    border-color: var(--crm-border);
    box-shadow: var(--crm-shadow-soft);
}

.crm-page-inbox .inbox-metric-pill {
    min-height: 42px;
    border-color: var(--crm-border-soft);
    border-radius: 8px;
    background: #ffffff;
}

.crm-page-inbox .inbox-metric-pill.green {
    background: var(--crm-green-soft);
}

.crm-page-inbox .inbox-metric-pill.amber {
    background: var(--crm-amber-soft);
}

.crm-page-inbox .inbox-metric-pill.blue {
    background: var(--crm-blue-soft);
}

.crm-page-inbox .inbox-workspace-scroll {
    border-color: var(--crm-border);
    box-shadow: var(--crm-shadow-soft);
}

.crm-page-inbox .conversation-panel {
    background: #f8fafc;
}

.crm-page-inbox .conversation-panel .panel-heading {
    background: #ffffff;
}

.crm-page-inbox .conversation-controls-scroll {
    border-bottom-color: var(--crm-border-soft);
    background: #f8fafc;
}

.crm-page-inbox .conversation-list {
    background: #f5f8fb;
}

.crm-page-inbox .conversation-select,
.crm-page-inbox .conversation-list .conversation-row .conversation-item {
    border-color: var(--crm-border-soft);
    background: #ffffff;
}

.crm-page-inbox .conversation-list .conversation-row .conversation-item:hover {
    border-color: #b8c9da;
    background: #fbfdff;
}

.crm-page-inbox .conversation-list .conversation-item.active {
    border-color: #9bddb7;
    background: var(--crm-green-soft);
    box-shadow: inset 4px 0 0 var(--crm-green);
}

.crm-page-inbox .conversation-list .conversation-item.unread:not(.active) {
    border-left: 4px solid var(--crm-amber);
}

.crm-page-inbox .conversation-top strong,
.crm-page-inbox .chat-title h2 {
    color: var(--crm-text);
    font-weight: 850;
}

.crm-page-inbox .conversation-copy p,
.crm-page-inbox .chat-title p {
    color: var(--crm-muted);
}

.crm-page-inbox .chat-panel {
    background: #ffffff;
}

.crm-page-inbox .chat-header {
    border-bottom: 1px solid var(--crm-border-soft);
    background: #ffffff;
}

.crm-page-inbox .chat-triage-bar {
    background: #f8fafc;
}

.crm-page-inbox .chat-context-drawer {
    border-color: var(--crm-border-soft);
    background: #ffffff;
}

.crm-page-inbox .message-list {
    background:
        linear-gradient(180deg, rgba(255, 255, 255, 0.76), rgba(246, 248, 251, 0.9)),
        #eef3f8;
}

.crm-page-inbox .message-bubble {
    border-color: #d4e0eb;
    background: #ffffff;
    box-shadow: 0 6px 16px rgba(15, 23, 42, 0.06);
}

.crm-page-inbox .message-bubble.outbound {
    border-color: #9be1b6;
    background: #e2f8eb;
}

.crm-page-inbox .message-meta {
    color: #68798d;
}

.crm-page-inbox .quick-replies {
    border-top-color: var(--crm-border-soft);
    background: #ffffff;
}

.crm-page-inbox .quick-replies button {
    border-color: #c8dcf8;
    background: var(--crm-blue-soft);
    color: #1f4f96;
}

.crm-page-inbox .composer {
    border-top-color: var(--crm-border-soft);
    background: #ffffff;
}

.crm-page-inbox .composer-shell textarea {
    border-color: var(--crm-border);
    background: #fbfdff;
}

.crm-page-inbox .detail-card,
.crm-page-inbox .team-notes,
.crm-page-inbox .template-send-card {
    border-color: var(--crm-border);
    box-shadow: none;
}

@media (max-width: 1180px) {
    .crm-page-inbox {
        --inbox-list-width: clamp(320px, 34vw, 390px);
    }
}

@media (max-width: 900px) {
    .crm-page {
        width: min(100vw - 20px, 100%);
    }

    .crm-header {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .inbox-workspace {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .conversation-panel,
    .crm-page-inbox .chat-panel {
        height: auto;
        min-height: auto;
        max-height: none;
    }

    .crm-page-inbox .conversation-panel {
        border-right: 0;
        border-bottom: 1px solid var(--crm-border);
    }

    .crm-page-inbox .conversation-list {
        max-height: 420px;
    }
}

@media (max-width: 640px) {
    .header-facts,
    .crm-page-inbox .inbox-metric-row {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .header-facts span {
        justify-content: space-between;
    }

    .crm-page-inbox .message-bubble {
        max-width: 94%;
    }
}

/* CRM clarity refresh: final surface pass for inbox, templates, and operational screens. */
.crm-shell {
    --clarity-text: #111827;
    --clarity-muted: #5f6f84;
    --clarity-border: #d2deea;
    --clarity-soft-border: #e5edf5;
    --clarity-raised: #f8fafc;
    --clarity-green: #0b7a4d;
    --clarity-green-soft: #eefbf4;
    --clarity-blue: #245fb7;
    --clarity-blue-soft: #eef5ff;
    --clarity-amber: #a95408;
    --clarity-amber-soft: #fff7e8;
    --clarity-red: #b4233c;
    --clarity-shadow: 0 14px 36px rgba(18, 28, 45, 0.07);
    background:
        linear-gradient(180deg, #f6f9fc 0%, #eef4f8 46%, #f7f9fc 100%);
}

.crm-page {
    width: min(1600px, calc(100vw - 30px));
}

.crm-header,
.panel,
.professional-surface,
.summary-card,
.contact-overview-card,
.analytics-command-center .analytics-card,
.analytics-insight-card,
.limit-health-card,
.limit-card,
.usage-panel,
.campaign-control-panel,
.campaign-queue-panel,
.template-library,
.template-form,
.contact-studio,
.table-wrap {
    border-color: var(--clarity-border);
    box-shadow: var(--clarity-shadow);
}

.crm-header {
    background:
        linear-gradient(135deg, rgba(255, 255, 255, 0.98) 0%, rgba(244, 250, 252, 0.96) 56%, rgba(238, 251, 244, 0.92) 100%);
}

.crm-header h1,
.section-toolbar h2,
.section-toolbar h3,
.inbox-command-bar h2,
.template-form-header h3 {
    letter-spacing: 0;
}

.section-toolbar {
    align-items: flex-start;
    gap: 14px;
}

.section-toolbar > div:first-child,
.template-form-header > div,
.inbox-command-copy,
.campaign-hero-copy {
    min-width: 0;
}

.toolbar-actions,
.row-actions,
.header-actions,
.date-filters {
    flex-wrap: wrap;
}

.primary-btn,
.secondary-btn,
.danger-btn,
.text-btn {
    white-space: nowrap;
}

.secondary-btn:focus-visible,
.primary-btn:focus-visible,
.text-btn:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible {
    outline: 2px solid rgba(36, 95, 183, 0.32);
    outline-offset: 2px;
}

.crm-page-inbox {
    --inbox-pane-height: clamp(670px, calc(100vh - 220px), 930px);
    --inbox-list-width: clamp(370px, 29vw, 470px);
    --inbox-control-height: clamp(168px, 22vh, 236px);
}

.crm-page-inbox .summary-strip {
    display: none;
}

.crm-page-inbox .inbox-layout {
    display: grid;
    gap: 12px;
}

.crm-page-inbox .inbox-command-bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 16px;
    align-items: center;
    margin: 0;
    padding: 16px;
    border: 1px solid var(--clarity-border);
    border-left: 4px solid var(--clarity-green);
    background:
        linear-gradient(135deg, #ffffff 0%, #fbfdff 58%, #f1fbf5 100%);
    box-shadow: var(--clarity-shadow);
}

.crm-page-inbox .inbox-command-copy {
    display: grid;
    gap: 8px;
}

.crm-page-inbox .inbox-command-bar h2 {
    margin: 0;
    color: var(--clarity-text);
    font-size: 1.16rem;
    font-weight: 900;
}

.crm-page-inbox .inbox-command-bar p {
    margin: 0;
    color: var(--clarity-muted);
    font-size: 0.86rem;
    font-weight: 650;
}

.crm-page-inbox .inbox-metric-row {
    display: grid;
    grid-template-columns: repeat(4, minmax(112px, 1fr));
    gap: 8px;
}

.crm-page-inbox .inbox-metric-pill {
    min-width: 0;
    min-height: 46px;
    display: grid;
    grid-template-columns: 28px minmax(0, auto) minmax(0, 1fr);
    align-items: center;
    gap: 7px;
    padding: 8px 10px;
    border: 1px solid var(--clarity-soft-border);
    border-radius: 8px;
    background: #ffffff;
    color: #48596e;
}

.crm-page-inbox .inbox-metric-pill .app-icon {
    width: 17px;
    height: 17px;
}

.crm-page-inbox .inbox-metric-pill strong {
    color: var(--clarity-text);
    font-size: 1rem;
    font-weight: 900;
    line-height: 1;
}

.crm-page-inbox .inbox-metric-pill small {
    min-width: 0;
    overflow: hidden;
    color: inherit;
    font-size: 0.72rem;
    font-weight: 850;
    line-height: 1.15;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
}

.crm-page-inbox .inbox-metric-pill.green {
    border-color: #b9e8cb;
    background: var(--clarity-green-soft);
    color: #12623f;
}

.crm-page-inbox .inbox-metric-pill.amber {
    border-color: #f6d69d;
    background: var(--clarity-amber-soft);
    color: #8f3f07;
}

.crm-page-inbox .inbox-metric-pill.blue {
    border-color: #bed5fb;
    background: var(--clarity-blue-soft);
    color: #1e4f97;
}

.crm-page-inbox .inbox-command-bar .toolbar-actions {
    justify-content: flex-end;
    gap: 8px;
}

.crm-page-inbox .inbox-command-bar .sync-status {
    min-height: 40px;
    border: 1px solid #bed5fb;
    background: #f3f8ff;
    color: #1f4f96;
}

.inbox-state-strip {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
}

.inbox-state-strip > span {
    min-width: 0;
    min-height: 58px;
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    grid-template-rows: auto auto;
    align-items: center;
    column-gap: 10px;
    padding: 10px 12px;
    border: 1px solid var(--clarity-soft-border);
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 8px 20px rgba(18, 28, 45, 0.045);
}

.inbox-state-strip .app-icon {
    grid-row: 1 / span 2;
    width: 34px;
    height: 34px;
    padding: 8px;
    border-radius: 8px;
    background: var(--clarity-blue-soft);
    color: var(--clarity-blue);
}

.inbox-state-strip small,
.inbox-state-strip strong {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.inbox-state-strip small {
    color: #6b7b8f;
    font-size: 0.72rem;
    font-weight: 850;
    text-transform: uppercase;
}

.inbox-state-strip strong {
    color: var(--clarity-text);
    font-size: 0.9rem;
    font-weight: 850;
}

.crm-page-inbox .quick-chat-card {
    display: grid;
    gap: 14px;
    padding: 16px;
    border-color: var(--clarity-border);
    background: #ffffff;
    box-shadow: var(--clarity-shadow);
}

.crm-page-inbox .quick-chat-header {
    align-items: center;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--clarity-soft-border);
}

.crm-page-inbox .quick-chat-title {
    min-width: 0;
}

.crm-page-inbox .quick-chat-fields {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
}

.crm-page-inbox .quick-chat-fields label,
.crm-page-inbox .template-send-fields label,
.template-form label,
.contact-studio .contact-editor label {
    min-width: 0;
}

.crm-page-inbox .quick-chat-template {
    display: grid;
    grid-template-columns: minmax(220px, 1.2fr) minmax(190px, 1fr) 100px minmax(180px, 1fr) minmax(160px, 0.85fr) minmax(136px, auto);
    gap: 10px;
    align-items: end;
    padding: 12px;
    border: 1px solid var(--clarity-soft-border);
    border-radius: 8px;
    background: var(--clarity-raised);
}

.crm-page-inbox .quick-chat-actions {
    justify-content: flex-end;
}

.crm-page-inbox .inbox-workspace-scroll {
    overflow: hidden;
    border: 1px solid var(--clarity-border);
    border-radius: 8px;
    background: #ffffff;
    box-shadow: var(--clarity-shadow);
}

.crm-page-inbox .inbox-workspace {
    width: 100%;
    display: grid;
    grid-template-columns: minmax(340px, var(--inbox-list-width)) minmax(0, 1fr);
    gap: 0;
}

.crm-page-inbox .conversation-panel,
.crm-page-inbox .chat-panel {
    height: var(--inbox-pane-height);
    min-height: var(--inbox-pane-height);
    max-height: var(--inbox-pane-height);
    border: 0;
    border-radius: 0;
    box-shadow: none;
}

.crm-page-inbox .conversation-panel {
    display: grid;
    grid-template-rows: auto minmax(0, auto) minmax(0, 1fr);
    border-right: 1px solid var(--clarity-border);
    background: #f6f9fc;
}

.crm-page-inbox .conversation-panel .panel-heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    min-height: 66px;
    padding: 14px;
    border-bottom: 1px solid var(--clarity-soft-border);
    background: #ffffff;
}

.crm-page-inbox .conversation-panel .panel-heading h3,
.crm-page-inbox .conversation-panel .panel-heading p {
    margin: 0;
}

.crm-page-inbox .conversation-panel .panel-heading h3 {
    color: var(--clarity-text);
    font-size: 1rem;
    font-weight: 900;
}

.crm-page-inbox .conversation-panel .panel-heading p {
    margin-top: 3px;
    color: var(--clarity-muted);
    font-size: 0.8rem;
    font-weight: 650;
}

.crm-page-inbox .conversation-controls-scroll {
    max-height: var(--inbox-control-height);
    display: grid;
    gap: 10px;
    overflow-y: auto;
    padding: 10px;
    border-bottom: 1px solid var(--clarity-border);
    background: #f9fbfd;
}

.crm-page-inbox .filter-stack {
    display: grid;
    gap: 8px;
    padding: 0;
    background: transparent;
}

.crm-page-inbox .filter-stack input,
.crm-page-inbox .filter-stack select,
.crm-page-inbox .inline-triage-grid input,
.crm-page-inbox .inline-triage-grid select,
.template-send-fields input,
.template-send-fields select {
    min-height: 38px;
}

.conversation-filter-drawer,
.bulk-send-drawer,
.chat-context-drawer {
    border: 1px solid var(--clarity-soft-border);
    background: #ffffff;
}

.conversation-filter-drawer > summary,
.bulk-send-drawer > summary,
.chat-context-drawer > summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 42px;
    padding: 10px 12px;
    color: #26354a;
}

.conversation-filter-drawer > summary small,
.bulk-send-drawer > summary small,
.chat-context-drawer > summary small {
    color: #6b7b8f;
    font-weight: 700;
}

.crm-page-inbox .bulk-send-drawer .bulk-send-card {
    padding: 10px 12px 12px;
    border-top: 1px solid var(--clarity-soft-border);
}

.crm-page-inbox .conversation-list {
    min-height: 0;
    overflow-y: auto;
    padding: 10px;
    background: #f4f7fb;
}

.crm-page-inbox .conversation-list .conversation-row {
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr);
    gap: 8px;
    margin-bottom: 8px;
}

.crm-page-inbox .conversation-select,
.crm-page-inbox .conversation-list .conversation-row .conversation-item {
    border-color: var(--clarity-soft-border);
    background: #ffffff;
}

.crm-page-inbox .conversation-select {
    width: 32px;
    min-height: 82px;
    display: grid;
    place-items: center;
}

.crm-page-inbox .conversation-list .conversation-row .conversation-item {
    min-height: 82px;
    padding: 10px;
    transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
}

.crm-page-inbox .conversation-list .conversation-row .conversation-item:hover {
    border-color: #b7c9dc;
    background: #fbfdff;
    box-shadow: 0 8px 18px rgba(18, 28, 45, 0.055);
}

.crm-page-inbox .conversation-list .conversation-item.active {
    border-color: #87d6a8;
    background: #f0fdf5;
    box-shadow: inset 4px 0 0 var(--clarity-green), 0 8px 18px rgba(11, 122, 77, 0.08);
}

.crm-page-inbox .conversation-list .conversation-item.unread:not(.active) {
    border-left: 4px solid var(--clarity-amber);
}

.crm-page-inbox .conversation-copy {
    min-width: 0;
}

.crm-page-inbox .conversation-copy p {
    display: -webkit-box;
    overflow: hidden;
    color: var(--clarity-muted);
    font-size: 0.82rem;
    line-height: 1.35;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
}

.crm-page-inbox .conversation-list .chip-row {
    gap: 5px;
}

.crm-page-inbox .chat-panel {
    display: grid;
    grid-template-rows: auto auto auto minmax(0, 1fr);
    background: #ffffff;
}

.crm-page-inbox .chat-header {
    min-height: 72px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--clarity-soft-border);
    background: #ffffff;
}

.crm-page-inbox .chat-title h2,
.crm-page-inbox .chat-title p {
    margin: 0;
}

.crm-page-inbox .chat-title h2 {
    color: var(--clarity-text);
    font-size: 1.06rem;
    font-weight: 900;
}

.crm-page-inbox .chat-title p {
    margin-top: 3px;
    color: var(--clarity-muted);
    font-size: 0.82rem;
    font-weight: 650;
}

.crm-page-inbox .chat-triage-bar {
    display: grid;
    gap: 10px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--clarity-soft-border);
    background: #f9fbfd;
}

.crm-page-inbox .triage-summary {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.crm-page-inbox .inline-triage-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 9px;
}

.crm-page-inbox .chat-context-drawer {
    border-width: 0 0 1px;
    border-radius: 0;
}

.crm-page-inbox .chat-context-drawer > summary {
    padding: 12px 14px;
    background: #ffffff;
}

.crm-page-inbox .chat-context-grid {
    max-height: 260px;
    display: grid;
    grid-template-columns: minmax(330px, 1.05fr) minmax(280px, 0.95fr);
    gap: 12px;
    overflow-y: auto;
    padding: 12px 14px;
    background: #f8fafc;
}

.crm-page-inbox .detail-card,
.crm-page-inbox .team-notes,
.crm-page-inbox .template-send-card {
    border-color: var(--clarity-soft-border);
    background: #ffffff;
}

.crm-page-inbox .template-send-card {
    display: grid;
    gap: 10px;
}

.template-send-fields {
    display: grid;
    grid-template-columns: minmax(190px, 1fr) 104px minmax(180px, 0.95fr);
    gap: 9px;
    align-items: end;
}

.template-preview-card {
    border-color: var(--clarity-soft-border);
    background: #f8fafc;
}

.crm-page-inbox .chat-workbench,
.crm-page-inbox .chat-thread {
    min-height: 0;
}

.crm-page-inbox .chat-thread {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto auto;
}

.crm-page-inbox .message-list {
    min-height: 0;
    padding: 18px;
    background:
        linear-gradient(180deg, rgba(255, 255, 255, 0.72), rgba(246, 249, 252, 0.92)),
        repeating-linear-gradient(135deg, rgba(36, 95, 183, 0.035) 0 12px, transparent 12px 24px),
        #eef3f8;
}

.crm-page-inbox .message-bubble {
    max-width: min(76%, 760px);
    border-color: #d5e0eb;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 7px 18px rgba(15, 23, 42, 0.065);
}

.crm-page-inbox .message-bubble.outbound {
    border-color: #9fe2b8;
    background: #e3f8ec;
}

.crm-page-inbox .quick-replies {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding: 10px 14px;
    border-top: 1px solid var(--clarity-soft-border);
    background: #ffffff;
}

.crm-page-inbox .quick-replies button {
    flex: 0 0 auto;
    min-height: 34px;
    border-color: #bfd6fb;
    background: #f2f7ff;
    color: #1f4f96;
}

.crm-page-inbox .composer {
    grid-template-columns: minmax(0, 1fr) 128px;
    gap: 10px;
    padding: 12px 14px;
    border-top: 1px solid var(--clarity-soft-border);
    background: #ffffff;
}

.crm-page-inbox .composer-shell textarea {
    min-height: 58px;
    max-height: 112px;
    border-color: var(--clarity-border);
    background: #fbfdff;
}

.templates-grid {
    grid-template-columns: minmax(540px, 1fr) minmax(360px, 420px);
    gap: 18px;
    align-items: start;
}

.template-library,
.template-form {
    gap: 14px;
    padding: 18px;
    background: #ffffff;
}

.template-library .section-toolbar,
.template-form-header {
    padding-bottom: 12px;
    border-bottom: 1px solid var(--clarity-soft-border);
}

.template-form-header p {
    margin: 4px 0 0;
    color: var(--clarity-muted);
    font-size: 0.82rem;
    font-weight: 650;
    line-height: 1.4;
}

.template-library-alert,
.template-form-guidance {
    min-width: 0;
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    padding: 11px;
    border: 1px solid #c5e9d2;
    border-radius: 8px;
    background: linear-gradient(135deg, #f0fdf4 0%, #f7fbff 100%);
}

.template-library-alert .app-icon,
.template-form-guidance .app-icon {
    width: 40px;
    height: 40px;
    padding: 10px;
    border-radius: 8px;
    background: #ffffff;
    color: var(--clarity-green);
}

.template-library-alert strong,
.template-library-alert small,
.template-form-guidance strong,
.template-form-guidance small {
    display: block;
    min-width: 0;
}

.template-library-alert strong,
.template-form-guidance strong {
    color: var(--clarity-text);
    font-size: 0.92rem;
    font-weight: 900;
}

.template-library-alert small,
.template-form-guidance small {
    margin-top: 3px;
    color: var(--clarity-muted);
    font-size: 0.78rem;
    font-weight: 700;
    line-height: 1.35;
}

.template-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
}

.template-stats article {
    min-height: 74px;
    display: grid;
    align-content: center;
    border: 1px solid var(--clarity-soft-border);
    border-left: 4px solid #94a3b8;
    border-radius: 8px;
    background: #fbfdff;
    padding: 12px;
}

.template-stats article:nth-child(2) {
    border-left-color: var(--clarity-green);
}

.template-stats article:nth-child(3) {
    border-left-color: var(--clarity-amber);
}

.template-stats article:nth-child(4) {
    border-left-color: var(--clarity-blue);
}

.template-stats span {
    color: #607189;
    font-size: 0.72rem;
    font-weight: 850;
    text-transform: uppercase;
}

.template-stats strong {
    margin-top: 5px;
    color: var(--clarity-text);
    font-size: 1.34rem;
    font-weight: 900;
    line-height: 1;
}

.template-library > input[type="search"] {
    min-height: 44px;
    border-color: var(--clarity-border);
    background: #fbfdff;
}

.template-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px;
    margin: 0;
    padding: 14px;
    border: 1px solid var(--clarity-soft-border);
    border-left: 4px solid #94a3b8;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 8px 20px rgba(18, 28, 45, 0.045);
}

.template-row:has(.chip.approved) {
    border-left-color: var(--clarity-green);
}

.template-row-header {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px;
    align-items: start;
}

.template-row-header h3,
.template-row-header p {
    min-width: 0;
    overflow-wrap: anywhere;
}

.template-row-header h3 {
    margin: 0;
    color: var(--clarity-text);
    font-size: 0.98rem;
    font-weight: 900;
}

.template-row-header p {
    margin: 6px 0 0;
    color: #4f6075;
    font-size: 0.88rem;
    line-height: 1.5;
    white-space: pre-wrap;
}

.template-meta,
.template-variables,
.template-actions {
    grid-column: 1 / -1;
}

.template-meta {
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-start;
    gap: 6px;
    text-align: left;
}

.template-meta span,
.template-variables span {
    max-width: 100%;
    overflow: hidden;
    border: 1px solid var(--clarity-soft-border);
    border-radius: 8px;
    background: #f8fafc;
    color: #44546a;
    padding: 5px 8px;
    font-size: 0.75rem;
    font-weight: 850;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.template-variables {
    justify-content: flex-start;
}

.template-actions {
    justify-content: flex-end;
    border-top: 1px solid var(--clarity-soft-border);
    padding-top: 10px;
}

.template-presets {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.template-presets .text-btn {
    min-height: 40px;
    border: 1px solid #d7e5f6;
    background: #f2f7ff;
    color: #1f4f96;
}

.template-form-row {
    gap: 10px;
}

.template-image-picker,
.template-preview-panel {
    border-color: var(--clarity-border);
}

.template-preview-panel {
    background: #f8fafc;
}

.template-preview-panel > span {
    color: #607189;
    font-size: 0.72rem;
    font-weight: 850;
    text-transform: uppercase;
}

.template-preview-panel p {
    color: var(--clarity-muted);
    font-size: 0.8rem;
    font-weight: 650;
}

.whatsapp-preview-bubble {
    border-color: #a6dcb9;
    background: #e8f8ef;
}

.template-form-actions {
    display: grid;
    grid-template-columns: minmax(92px, 0.65fr) minmax(150px, 1fr) minmax(150px, 1fr);
    gap: 9px;
}

.contact-overview-grid,
.analytics-command-center,
.analytics-insight-grid,
.limit-health-strip,
.limits-panel .limit-overview-grid {
    gap: 12px;
}

.contact-studio,
.contact-filters,
.campaign-workflow-section,
.campaign-source-panel,
.campaign-contact-picker,
.campaign-preview-panel,
.campaign-media-panel,
.campaign-review-panel,
.usage-panel {
    background: #ffffff;
}

.contact-filters {
    display: grid;
    grid-template-columns: minmax(220px, 1fr) minmax(150px, 0.38fr) minmax(160px, 0.42fr) minmax(120px, auto);
    gap: 10px;
}

.table-wrap {
    border-radius: 8px;
    overflow: auto;
}

thead th {
    background: #f3f7fb;
    color: #506176;
    letter-spacing: 0;
}

tbody tr {
    background: #ffffff;
}

tbody tr:hover {
    background: #f8fbff;
}

.campaign-control-panel,
.campaign-queue-panel {
    border-color: var(--clarity-border);
    background: #ffffff;
}

.campaign-hero {
    border-color: #cbddeb;
    background:
        linear-gradient(135deg, #ffffff 0%, #f7fbff 52%, #eefbf4 100%);
}

.campaign-insights article,
.campaign-queue-overview article,
.campaign-review-summary article,
.analytics-command-center .analytics-card,
.contact-overview-card,
.limit-health-card,
.limit-card {
    border-radius: 8px;
}

.analytics-command-center .analytics-card,
.contact-overview-card {
    border-left: 4px solid #94a3b8;
    background: #ffffff;
}

.analytics-command-center .analytics-card.success,
.contact-overview-card.success {
    border-left-color: var(--clarity-green);
}

.analytics-command-center .analytics-card.warning,
.contact-overview-card.warning {
    border-left-color: var(--clarity-amber);
}

.analytics-command-center .analytics-card.danger,
.contact-overview-card.danger {
    border-left-color: var(--clarity-red);
}

.analytics-command-center .analytics-card.blue,
.contact-overview-card.blue {
    border-left-color: var(--clarity-blue);
}

.analytics-insight-card,
.limit-health-card,
.limit-card {
    background: #ffffff;
}

.usage-columns {
    gap: 14px;
}

.empty-state {
    border-style: dashed;
}

@media (max-width: 1280px) {
    .crm-page-inbox {
        --inbox-list-width: clamp(330px, 34vw, 400px);
    }

    .crm-page-inbox .inbox-metric-row,
    .template-stats {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .templates-grid {
        grid-template-columns: 1fr;
    }

    .contact-filters {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 1080px) {
    .crm-page-inbox .inbox-command-bar {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .inbox-command-bar .toolbar-actions {
        justify-content: flex-start;
    }

    .crm-page-inbox .inbox-workspace {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .conversation-panel {
        height: 420px;
        min-height: 420px;
        max-height: 420px;
        border-right: 0;
        border-bottom: 1px solid var(--clarity-border);
    }

    .crm-page-inbox .chat-panel {
        height: var(--inbox-pane-height);
        min-height: var(--inbox-pane-height);
    }

    .crm-page-inbox .quick-chat-fields,
    .crm-page-inbox .quick-chat-template,
    .crm-page-inbox .inline-triage-grid,
    .crm-page-inbox .chat-context-grid,
    .template-send-fields {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .crm-page-inbox .quick-chat-template-copy,
    .template-inline-status,
    .template-preview-card,
    .template-send-actions {
        grid-column: 1 / -1;
    }
}

@media (max-width: 760px) {
    .crm-page {
        width: min(100vw - 20px, 100%);
        padding: 14px 10px 28px;
    }

    .crm-page-inbox {
        --inbox-pane-height: 620px;
        --inbox-control-height: 190px;
    }

    .crm-header,
    .crm-page-inbox .inbox-command-bar,
    .inbox-state-strip,
    .crm-page-inbox .quick-chat-fields,
    .crm-page-inbox .quick-chat-template,
    .crm-page-inbox .inline-triage-grid,
    .crm-page-inbox .chat-context-grid,
    .template-send-fields,
    .template-form-row,
    .template-form-actions,
    .contact-filters {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .inbox-metric-row,
    .template-stats {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .conversation-panel {
        height: 380px;
        min-height: 380px;
        max-height: 380px;
    }

    .crm-page-inbox .composer {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .message-bubble {
        max-width: 94%;
    }

    .template-row-header {
        grid-template-columns: 1fr;
    }

    .template-actions,
    .crm-page-inbox .quick-chat-actions,
    .crm-page-inbox .inbox-command-bar .toolbar-actions {
        justify-content: stretch;
    }

    .template-actions > *,
    .crm-page-inbox .quick-chat-actions > *,
    .crm-page-inbox .inbox-command-bar .toolbar-actions > * {
        flex: 1 1 auto;
    }
}

/* Inbox fit pass: compact, readable, and overflow-safe on desktop CRM screens. */
.crm-page-inbox,
.crm-page-inbox * {
    box-sizing: border-box;
}

.crm-page-inbox {
    --inbox-pane-height: clamp(640px, calc(100vh - 250px), 800px);
    --inbox-list-width: clamp(318px, 24vw, 392px);
    --inbox-control-height: clamp(132px, 17vh, 184px);
}

.crm-page-inbox .crm-header {
    padding: 16px 18px;
}

.crm-page-inbox .crm-header h1 {
    font-size: 1.55rem;
}

.crm-page-inbox .crm-header .subtitle {
    max-width: 760px;
}

.crm-page-inbox .inbox-layout {
    gap: 10px;
}

.crm-page-inbox .inbox-command-bar {
    gap: 12px;
    padding: 12px 14px;
}

.crm-page-inbox .inbox-command-bar .toolbar-actions {
    align-items: center;
}

.crm-page-inbox .inbox-metric-row {
    grid-template-columns: repeat(4, minmax(104px, 1fr));
}

.crm-page-inbox .inbox-metric-pill {
    min-height: 38px;
    padding: 7px 9px;
}

.crm-page-inbox .inbox-state-strip {
    gap: 8px;
}

.crm-page-inbox .inbox-state-strip > span {
    min-height: 50px;
    padding: 8px 10px;
}

.crm-page-inbox .inbox-workspace-scroll {
    overflow: hidden;
}

.crm-page-inbox .inbox-workspace {
    grid-template-columns: minmax(312px, var(--inbox-list-width)) minmax(0, 1fr);
    min-width: 0;
}

.crm-page-inbox .conversation-panel,
.crm-page-inbox .chat-panel {
    min-width: 0;
}

.crm-page-inbox .conversation-panel .panel-heading {
    min-height: 58px;
    padding: 11px 12px;
}

.crm-page-inbox .conversation-controls-scroll {
    max-height: var(--inbox-control-height);
    gap: 8px;
    padding: 9px;
}

.crm-page-inbox .conversation-filter-drawer > summary,
.crm-page-inbox .bulk-send-drawer > summary {
    min-height: 38px;
    padding: 8px 10px;
}

.crm-page-inbox .conversation-list {
    padding: 8px;
}

.crm-page-inbox .conversation-list .conversation-row {
    grid-template-columns: 28px minmax(0, 1fr);
    gap: 7px;
    margin-bottom: 7px;
}

.crm-page-inbox .conversation-select {
    width: 28px;
    min-height: 76px;
}

.crm-page-inbox .conversation-select input {
    width: 14px;
    height: 14px;
    min-height: 14px;
}

.crm-page-inbox .conversation-list .conversation-row .conversation-item {
    min-height: 76px;
    grid-template-columns: 38px minmax(0, 1fr);
    gap: 9px;
    padding: 9px;
}

.crm-page-inbox .conversation-list .avatar {
    width: 38px;
    height: 38px;
}

.crm-page-inbox .conversation-top {
    align-items: flex-start;
}

.crm-page-inbox .conversation-title-stack strong,
.crm-page-inbox .conversation-top strong {
    font-size: 0.88rem;
    line-height: 1.22;
}

.crm-page-inbox .conversation-title-stack small,
.crm-page-inbox .conversation-time-stack span {
    font-size: 0.7rem;
}

.crm-page-inbox .conversation-copy p {
    margin-top: 4px;
    -webkit-line-clamp: 1;
}

.crm-page-inbox .conversation-list .chip-row {
    margin-top: 6px;
}

.crm-page-inbox .conversation-list .chip {
    max-width: 100px;
    min-height: 20px;
    padding: 2px 7px;
}

.crm-page-inbox .chat-header {
    min-height: 64px;
    padding: 10px 14px;
}

.crm-page-inbox .chat-title .avatar.large {
    width: 42px;
    height: 42px;
    flex-basis: 42px;
}

.crm-page-inbox .header-actions {
    flex-wrap: nowrap;
}

.crm-page-inbox .chat-triage-bar {
    gap: 8px;
    padding: 9px 12px;
}

.crm-page-inbox .triage-summary {
    gap: 5px;
}

.crm-page-inbox .triage-summary .chip {
    min-height: 22px;
    padding: 3px 8px;
    font-size: 0.72rem;
}

.crm-page-inbox .inline-triage-grid {
    grid-template-columns: minmax(112px, 0.7fr) minmax(140px, 0.85fr) minmax(142px, 0.75fr) minmax(170px, 1fr);
    gap: 8px;
}

.crm-page-inbox .inline-triage-grid label > span {
    margin-bottom: 3px;
    font-size: 0.68rem;
}

.crm-page-inbox .inline-triage-grid input,
.crm-page-inbox .inline-triage-grid select {
    min-height: 34px;
    padding: 6px 9px;
    font-size: 0.82rem;
}

.crm-page-inbox .chat-context-drawer {
    min-width: 0;
}

.crm-page-inbox .chat-context-drawer > summary {
    min-height: 38px;
    padding: 9px 12px;
}

.crm-page-inbox .chat-context-grid {
    max-height: 218px;
    grid-template-columns: minmax(340px, 1.08fr) minmax(260px, 0.92fr);
    gap: 10px;
    overflow-x: hidden;
    overflow-y: auto;
    padding: 10px 12px;
}

.crm-page-inbox .chat-context-grid .detail-card,
.crm-page-inbox .chat-context-grid .template-send-card,
.crm-page-inbox .chat-context-grid .team-notes {
    min-width: 0;
    margin: 0;
}

.crm-page-inbox .chat-context-grid .template-send-card {
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 8px;
    padding: 10px;
}

.crm-page-inbox .detail-card-title h3,
.crm-page-inbox .notes-composer h3 {
    font-size: 0.88rem;
}

.crm-page-inbox .detail-card-title p,
.crm-page-inbox .notes-composer p {
    font-size: 0.74rem;
}

.crm-page-inbox .template-send-fields {
    grid-template-columns: minmax(0, 1.15fr) minmax(82px, 0.4fr) minmax(0, 1fr);
    gap: 7px;
}

.crm-page-inbox .template-send-fields .template-select-field,
.crm-page-inbox .template-send-fields .template-variable-field {
    grid-column: auto;
}

.crm-page-inbox .template-send-fields label span {
    font-size: 0.68rem;
}

.crm-page-inbox .template-send-fields input,
.crm-page-inbox .template-send-fields select {
    min-height: 34px;
    padding: 6px 9px;
    font-size: 0.82rem;
}

.crm-page-inbox .template-preview-card {
    gap: 5px;
    padding: 8px;
}

.crm-page-inbox .template-preview-card p {
    display: -webkit-box;
    overflow: hidden;
    font-size: 0.78rem;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
}

.crm-page-inbox .template-send-actions {
    gap: 7px;
}

.crm-page-inbox .template-send-actions .action-btn,
.crm-page-inbox .template-send-actions .secondary-btn {
    min-height: 34px;
    padding: 7px 10px;
}

.crm-page-inbox .chat-context-grid .team-notes {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    align-content: start;
    padding: 10px;
}

.crm-page-inbox .notes-composer {
    gap: 7px;
}

.crm-page-inbox .notes-composer textarea {
    min-height: 58px;
    max-height: 92px;
}

.crm-page-inbox .notes-composer .secondary-btn {
    min-height: 34px;
}

.crm-page-inbox .notes-list {
    max-height: 92px;
    margin-top: 0;
}

.crm-page-inbox .notes-list .empty-state {
    min-height: 58px;
    margin: 0;
}

.crm-page-inbox .chat-workbench,
.crm-page-inbox .chat-thread {
    min-width: 0;
    min-height: 0;
}

.crm-page-inbox .composer-warning {
    margin: 10px 14px 0;
    padding: 9px 11px;
    font-size: 0.8rem;
}

.crm-page-inbox .message-list {
    padding: 14px 16px;
}

.crm-page-inbox .quick-replies {
    padding: 8px 12px;
}

.crm-page-inbox .quick-replies button {
    min-height: 30px;
    padding: 6px 10px;
    font-size: 0.76rem;
}

.crm-page-inbox .composer {
    grid-template-columns: minmax(0, 1fr) 124px;
    gap: 9px;
    padding: 10px 12px;
}

.crm-page-inbox .composer-shell textarea {
    min-height: 52px;
    max-height: 92px;
}

.crm-page-inbox .composer > .primary-btn {
    min-height: 52px;
    padding-inline: 12px;
}

@media (min-width: 1500px) {
    .crm-page-inbox {
        --inbox-list-width: clamp(330px, 22vw, 405px);
        --inbox-pane-height: clamp(660px, calc(100vh - 232px), 840px);
    }
}

@media (max-width: 1280px) {
    .crm-page-inbox {
        --inbox-list-width: clamp(310px, 31vw, 370px);
    }

    .crm-page-inbox .inbox-metric-row {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .crm-page-inbox .chat-context-grid {
        grid-template-columns: 1fr;
        max-height: 300px;
    }
}

@media (max-width: 1080px) {
    .crm-page-inbox {
        --inbox-pane-height: 650px;
    }

    .crm-page-inbox .inline-triage-grid,
    .crm-page-inbox .template-send-fields {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .crm-page-inbox .template-send-fields .template-select-field,
    .crm-page-inbox .template-send-fields .template-variable-field {
        grid-column: 1 / -1;
    }
}

@media (max-width: 760px) {
    .crm-page-inbox {
        --inbox-pane-height: 620px;
        --inbox-control-height: 180px;
    }

    .crm-page-inbox .inbox-state-strip,
    .crm-page-inbox .inline-triage-grid,
    .crm-page-inbox .template-send-fields {
        grid-template-columns: 1fr;
    }

    .crm-page-inbox .header-actions {
        flex-wrap: wrap;
    }

    .crm-page-inbox .chat-context-grid {
        max-height: 360px;
    }

    .crm-page-inbox .composer {
        grid-template-columns: 1fr;
    }
}
</style>
