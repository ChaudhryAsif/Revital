const historyState = {
    chats: [],
    selectedChatId: null,
    selectedChatType: null,
    messages: [],
    filters: {
        searchText: '',
        messageType: '',
        date: ''
    }
};

HRMSUtil.onDOMContentLoaded(function () {
    loadChatStatistics();
    loadChatList();
    initializeEventListeners();
    unspin();
});

function initializeEventListeners() {
    // Search chats
    $('#searchChats').on('keyup', function () {
        const query = $(this).val().toLowerCase();
        filterChatList(query);
    });

    // Search messages
    $('#searchMessages').on('keyup', function () {
        historyState.filters.searchText = $(this).val();
        applyFilters();
    });

    // Filter by type
    $('#filterType').on('change', function () {
        historyState.filters.messageType = $(this).val();
        applyFilters();
    });

    // Filter by date
    $('#filterDate').on('change', function () {
        historyState.filters.date = $(this).val();
        applyFilters();
    });

    // Clear filters
    $('#clearFilters').on('click', function () {
        $('#searchMessages').val('');
        $('#filterType').val('');
        $('#filterDate').val('');
        historyState.filters = { searchText: '', messageType: '', date: '' };
        if (historyState.selectedChatId) {
            loadMessages(historyState.selectedChatId, historyState.selectedChatType);
        }
    });

    // Export history
    $('#exportHistoryBtn').on('click', function () {
        exportChatHistory();
    });
}

function loadChatList() {
    const url = sitePath + "api/UserChatAPI/chatlist";
    Ajax.get(url, function (resp) {
        if (resp.StatusCode === 200) {
            historyState.chats = resp.data || [];
            renderChatList(historyState.chats);
        } else {
            Swal.fire('Error', 'Failed to load chat list', 'error');
        }
    });
}

function renderChatList(chats) {
    const $list = $('#chatListHistory').empty();

    if (!chats || chats.length === 0) {
        $list.html('<div class="text-center text-muted p-4">No chats found</div>');
        return;
    }

    chats.forEach(chat => {
        const avatar = chat.Avatar || '/images/Revital-Health-mini.png';
        const activeClass = chat.Id === historyState.selectedChatId ? 'active' : '';
        const unreadBadge = chat.Unread && chat.Unread > 0
            ? `<span class="unread-badge">${chat.Unread}</span>`
            : '';

        const item = `
            <div class="chat-card ${activeClass}" data-chat-id="${chat.Id}" data-type="${chat.Type}">
                <div class="d-flex align-items-center">
                    <img src="${avatar}" class="rounded-circle me-2" width="44" height="44" alt="">
                    <div class="flex-grow-1" style="min-width: 0;">
                        <div class="d-flex justify-content-between align-items-start">
                            <strong class="text-truncate d-block">${chat.Title}</strong>
                            <div class="d-flex align-items-center gap-2">
                                <small class="text-muted">${chat.LastAt || ''}</small>
                                ${unreadBadge}
                            </div>
                        </div>
                        <small class="text-muted text-truncate d-block">${chat.Last || 'No messages'}</small>
                    </div>
                </div>
            </div>
        `;
        $list.append(item);
    });

    // Click event for chat selection
    $('.chat-card').on('click', function () {
        const chatId = $(this).data('chat-id');
        const chatType = $(this).data('type');
        selectChat(chatId, chatType);
    });
}

function filterChatList(query) {
    if (!query) {
        renderChatList(historyState.chats);
        return;
    }

    const filtered = historyState.chats.filter(chat => {
        const title = chat.Title?.toLowerCase() || '';
        return title.includes(query);
    });

    renderChatList(filtered);
}

function selectChat(chatId, chatType) {
    historyState.selectedChatId = chatId;
    historyState.selectedChatType = chatType;

    // Update active state
    $('.chat-card').removeClass('active');
    $(`.chat-card[data-chat-id="${chatId}"]`).addClass('active');

    // Update header
    const chat = historyState.chats.find(c => c.Id === chatId);
    if (chat) {
        $('#selectedChatTitle').text(chat.Title);
        if (chat.Type === 'group') {
            const memberCount = chat.members ? chat.members.length : 0;
            $('#selectedChatSubtitle').text(`Group • ${memberCount} members`);
        } else {
            $('#selectedChatSubtitle').text(chat.Presence?.Online ? 'Online' : 'Offline');
        }
    }

    // Load messages
    loadMessages(chatId, chatType);
}

function loadMessages(chatId, chatType) {
    const url = sitePath + `api/UserChatAPI/GetMessages?chatId=${chatId}&type=${chatType}`;

    Ajax.get(url, function (resp) {
        if (resp.StatusCode === 200) {
            historyState.messages = resp.data || [];
            renderMessages(historyState.messages);
        } else {
            Swal.fire('Error', 'Failed to load messages', 'error');
        }
    });
}

// ✅ UPDATED: Render messages - NO 3-dot menu, images at 150px max
function renderMessages(messages) {
    const $container = $('#messagesHistory').empty();

    if (!messages || messages.length === 0) {
        $container.html('<div class="text-center text-muted py-5">No messages in this conversation</div>');
        return;
    }

    // Group messages by date
    const grouped = groupMessagesByDate(messages);

    Object.keys(grouped).forEach(date => {
        // Add date divider
        $container.append(`
            <div class="date-divider">
                <span>${formatDateDivider(date)}</span>
            </div>
        `);

        // Render messages for this date
        grouped[date].forEach(msg => {
            const isMe = msg.FromMe;
            const bubbleClass = isMe ? 'me' : 'them';
            const unreadClass = !msg.IsRead && !isMe ? 'unread' : '';
            const messageId = msg.MessageId || msg.Id;

            let content = '';

            // Generate content based on message type
            if (msg.Type === 'text' || msg.Type === 'Text') {
                content = `<div>${escapeHtml(msg.Body || msg.MessageText)}</div>`;
            } else if (msg.Type === 'image' || msg.Type === 'Image') {
                // ✅ Set max-width to 150px (same as Chat page)
                content = `
                    <div class="message-media">
                        <img src="${msg.Url || msg.MediaUrl}" 
                             class="clickable-media" 
                             data-url="${msg.Url || msg.MediaUrl}" 
                             alt="Image"
                             style="max-width: 150px; max-height: 150px; object-fit: cover; border-radius: 8px; cursor: pointer;">
                    </div>`;
            } else if (msg.Type === 'video' || msg.Type === 'Video') {
                content = `
                    <div class="message-media">
                        <video src="${msg.Url || msg.MediaUrl}" controls style="max-width: 150px;"></video>
                    </div>`;
            } else if (msg.Type === 'audio' || msg.Type === 'Audio') {
                content = `
                    <div class="message-media">
                        <audio src="${msg.Url || msg.MediaUrl}" controls class="w-100"></audio>
                    </div>`;
            } else if (msg.Type === 'doc' || msg.Type === 'Document') {
                const fileName = msg.NameFile || msg.FileName || 'Document';
                const fileUrl = msg.Url || msg.MediaUrl || '#';
                const fileSize = msg.Size || msg.FileSize || '';

                // Check file extension
                let ext = '';
                if (fileName.includes('.')) {
                    ext = fileName.split('.').pop().toLowerCase();
                } else if (fileUrl.includes('.')) {
                    ext = fileUrl.split('.').pop().toLowerCase();
                }

                // Render based on file type
                if (['mp4', 'webm', 'ogg', 'mov', 'avi'].includes(ext)) {
                    content = `
                        <div class="message-media">
                            <video src="${fileUrl}" controls style="max-width: 150px;"></video>
                        </div>`;
                } else if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) {
                    // ✅ Set max-width to 150px (same as Chat page)
                    content = `
                        <div class="message-media">
                            <img src="${fileUrl}" 
                                 class="clickable-media" 
                                 data-url="${fileUrl}" 
                                 alt="Image"
                                 style="max-width: 150px; max-height: 150px; object-fit: cover; border-radius: 8px; cursor: pointer;">
                        </div>`;
                } else if (['mp3', 'wav', 'ogg', 'aac', 'm4a'].includes(ext)) {
                    content = `
                        <div class="message-media">
                            <audio src="${fileUrl}" controls class="w-100"></audio>
                        </div>`;
                } else {
                    // Document with icon
                    let iconClass = 'bi-file-earmark-text text-secondary';
                    if (ext === 'pdf') {
                        iconClass = 'bi-file-earmark-pdf text-danger';
                    } else if (ext === 'doc' || ext === 'docx') {
                        iconClass = 'bi-file-earmark-word text-primary';
                    } else if (ext === 'xls' || ext === 'xlsx') {
                        iconClass = 'bi-file-earmark-excel text-success';
                    } else if (ext === 'ppt' || ext === 'pptx') {
                        iconClass = 'bi-file-earmark-ppt text-warning';
                    }

                    content = `
                        <div class="message-doc">
                            <i class="bi ${iconClass} fs-3"></i>
                            <div class="flex-grow-1" style="min-width: 0;">
                                <a href="${fileUrl}" target="_blank" download title="${fileName}">
                                    ${fileName}
                                </a>
                                ${fileSize ? `<small class="text-muted d-block">${fileSize}</small>` : ''}
                            </div>
                        </div>`;
                }
            }

            const senderName = !isMe && msg.Name ? `<div class="small text-muted mb-1">${msg.Name}</div>` : '';

            // Read/Unread status
            const readStatus = !isMe && !msg.IsRead
                ? `<span class="unread-status">● Unread</span>`
                : (isMe && msg.IsRead ? `<span class="read-status">✓✓ Read</span>` : '');

            // ✅ NO DROPDOWN MENU - This is a read-only page
            $container.append(`
                <div class="d-flex ${isMe ? 'justify-content-end' : 'justify-content-start'} mb-2">
                    <div class="message-bubble ${bubbleClass} ${unreadClass}" data-message-id="${messageId}">
                        ${senderName}
                        ${content}
                        <div class="message-status small text-muted mt-1">
                            <span>${msg.At || msg.CreatedDate || ''}</span>
                        </div>
                    </div>
                </div>
            `);
        });
    });

    // Attach event listeners for clickable media
    $('.clickable-media').on('click', function () {
        const url = $(this).data('url');
        showMediaPreview(url);
    });
}

function groupMessagesByDate(messages) {
    return messages.reduce((groups, msg) => {
        const date = msg.CreatedDate ? new Date(msg.CreatedDate).toLocaleDateString() : 'Unknown';
        if (!groups[date]) {
            groups[date] = [];
        }
        groups[date].push(msg);
        return groups;
    }, {});
}

function formatDateDivider(dateStr) {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toLocaleDateString() === today.toLocaleDateString()) {
        return 'Today';
    } else if (date.toLocaleDateString() === yesterday.toLocaleDateString()) {
        return 'Yesterday';
    } else {
        return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    }
}

function applyFilters() {
    let filtered = [...historyState.messages];

    // Filter by search text
    if (historyState.filters.searchText) {
        const query = historyState.filters.searchText.toLowerCase();
        filtered = filtered.filter(msg => {
            const body = msg.Body?.toLowerCase() || msg.MessageText?.toLowerCase() || '';
            const fileName = msg.NameFile?.toLowerCase() || msg.FileName?.toLowerCase() || '';
            return body.includes(query) || fileName.includes(query);
        });
    }

    // Filter by message type
    if (historyState.filters.messageType) {
        filtered = filtered.filter(msg =>
            msg.Type?.toLowerCase() === historyState.filters.messageType.toLowerCase()
        );
    }

    // Filter by date
    if (historyState.filters.date) {
        filtered = filtered.filter(msg => {
            if (!msg.CreatedDate) return false;
            const msgDate = new Date(msg.CreatedDate).toLocaleDateString();
            const filterDate = new Date(historyState.filters.date).toLocaleDateString();
            return msgDate === filterDate;
        });
    }

    renderMessages(filtered);
}

function showMediaPreview(url) {
    const ext = url.split('.').pop().toLowerCase();
    let content = '';

    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) {
        content = `<img src="${url}" class="img-fluid" style="max-width: 100%; max-height: 80vh; object-fit: contain;" alt="Preview">`;
    } else if (['mp4', 'webm', 'ogg', 'mov'].includes(ext)) {
        content = `<video src="${url}" controls class="w-100" style="max-height: 80vh;"></video>`;
    } else {
        content = `<p>Preview not available</p>`;
    }

    $('#mediaPreviewBody').html(content);

    const modalElement = document.getElementById('mediaPreviewModal');
    const modal = new bootstrap.Modal(modalElement);
    modal.show();
}

function exportChatHistory() {
    if (!historyState.selectedChatId) {
        Swal.fire('Info', 'Please select a chat to export', 'info');
        return;
    }

    const chat = historyState.chats.find(c => c.Id === historyState.selectedChatId);
    if (!chat) return;

    let exportText = `Chat History - ${chat.Title}\n`;
    exportText += `Exported on: ${new Date().toLocaleString()}\n`;
    exportText += `${'='.repeat(50)}\n\n`;

    historyState.messages.forEach(msg => {
        const sender = msg.FromMe ? 'You' : msg.Name || 'Unknown';
        const timestamp = msg.At || msg.CreatedDate || '';
        const content = msg.Body || msg.MessageText || msg.NameFile || msg.FileName || '[Media]';
        const readStatus = msg.IsRead ? '' : ' [UNREAD]';
        exportText += `[${timestamp}] ${sender}: ${content}${readStatus}\n`;
    });

    // Create and download file
    const blob = new Blob([exportText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat-history-${chat.Title}-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    Swal.fire('Success', 'Chat history exported successfully', 'success');
}

function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text ? text.replace(/[&<>"']/g, m => map[m]) : '';
}

function loadChatStatistics() {
    const url = sitePath + "api/UserChatAPI/GetChatStatistics";

    Ajax.get(url, function (resp) {
        if (resp.StatusCode === 200 && resp.data) {
            $('#totalChats').text(resp.data.TotalChats || 0);
            $('#totalMessages').text(resp.data.TotalMessages || 0);
            $('#totalMedia').text(resp.data.TotalMedia || 0);
            $('#totalDocs').text(resp.data.TotalDocs || 0);
            $('#totalUnread').text(resp.data.TotalUnread || 0);
        } else {
            $('#totalChats').text(0);
            $('#totalMessages').text(0);
            $('#totalMedia').text(0);
            $('#totalDocs').text(0);
            $('#totalUnread').text(0);
        }
    }, function (error) {
        console.error('Failed to load statistics:', error);
        $('#totalChats').text(0);
        $('#totalMessages').text(0);
        $('#totalMedia').text(0);
        $('#totalDocs').text(0);
        $('#totalUnread').text(0);
    });
}