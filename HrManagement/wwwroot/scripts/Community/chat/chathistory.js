const historyState = {
    chats: [],
    selectedChatId: null,
    selectedChatType: null,
    messages: [],
    filters: {
        searchText: '',
        messageType: '',
        date: ''
    },
    currentMediaReplace: {
        messageId: null,
        messageType: null,
        currentUrl: null
    }
};

// Add these variables at the top after historyState declaration
let editingMessageId = null;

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

    // Replace file input change
    $('#replaceFileInput').on('change', function (e) {
        previewNewMedia(e.target.files[0]);
    });

    // Confirm replace
    $('#confirmReplaceBtn').on('click', function () {
        handleMediaReplace();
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

// Update the renderMessages function to include edit/delete menu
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
                content = `
        <div class="message-media">
            <img src="${msg.Url || msg.MediaUrl}" class="clickable-media" 
                 data-url="${msg.Url || msg.MediaUrl}" alt="Image">
        </div>`;
            } else if (msg.Type === 'video' || msg.Type === 'Video') {
                content = `
        <div class="message-media">
            <video src="${msg.Url || msg.MediaUrl}" controls style="max-width: 300px;"></video>
        </div>`;
            } else if (msg.Type === 'audio' || msg.Type === 'Audio') {
                content = `
        <div class="message-media">
            <audio src="${msg.Url || msg.MediaUrl}" controls></audio>
        </div>`;
            } else if (msg.Type === 'doc' || msg.Type === 'Document') {
                const fileName = msg.NameFile || msg.FileName || 'Document';
                const fileUrl = msg.Url || msg.MediaUrl || '#';
                const fileSize = msg.Size || msg.FileSize || '';

                // ✅ FIX: Check if it's actually a video file by extension
                let ext = '';
                if (fileName.includes('.')) {
                    ext = fileName.split('.').pop().toLowerCase();
                } else if (fileUrl.includes('.')) {
                    ext = fileUrl.split('.').pop().toLowerCase();
                }

                // ✅ If it's a video extension, render as video player instead of document
                if (['mp4', 'webm', 'ogg', 'mov', 'avi'].includes(ext)) {
                    content = `
            <div class="message-media">
                <video src="${fileUrl}" controls style="max-width: 300px;"></video>
            </div>`;
                }
                // ✅ If it's an image extension, render as image instead of document
                else if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) {
                    content = `
            <div class="message-media">
                <img src="${fileUrl}" class="clickable-media" 
                     data-url="${fileUrl}" alt="Image">
            </div>`;
                }
                // ✅ If it's an audio extension, render as audio player instead of document
                else if (['mp3', 'wav', 'ogg', 'aac', 'm4a'].includes(ext)) {
                    content = `
            <div class="message-media">
                <audio src="${fileUrl}" controls></audio>
            </div>`;
                }
                // Otherwise, render as document with appropriate icon
                else {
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
            <div class="d-flex align-items-center gap-2 p-2">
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

            // ✅ Show appropriate options based on message type
            const dropdownMenu = isMe ? `
    <div class="custom-dropdown chat-menu">
        <button class="dropdown-toggle btn btn-sm p-0" type="button">
            <i class="bi bi-three-dots-vertical"></i>
        </button>
        <ul class="dropdown-menu shadow-sm">
            ${(msg.Type === 'text' || msg.Type === 'Text') ?
                    `<li><a class="dropdown-item edit-msg" href="#" data-message-id="${messageId}"><i class="bi bi-pencil me-2 text-primary"></i>Edit</a></li>
                <li><hr class="dropdown-divider"></li>`
                    : ''}
            ${(msg.Type === 'image' || msg.Type === 'Image' || msg.Type === 'video' || msg.Type === 'Video' || msg.Type === 'audio' || msg.Type === 'Audio' || msg.Type === 'doc' || msg.Type === 'Document') ?
                    `<li><a class="dropdown-item replace-media-btn" href="#" data-message-id="${messageId}" data-type="${msg.Type.toLowerCase()}" data-url="${msg.Url || msg.MediaUrl}"><i class="bi bi-arrow-repeat me-2 text-info"></i>Replace</a></li>
                <li><hr class="dropdown-divider"></li>`
                    : ''}
            <li><a class="dropdown-item delete-msg text-danger" href="#" data-message-id="${messageId}"><i class="bi bi-trash me-2"></i>Delete</a></li>
        </ul>
    </div>` : '';

            $container.append(`
                <div class="d-flex ${isMe ? 'justify-content-end' : 'justify-content-start'} mb-2">
                    <div class="message-bubble ${bubbleClass} ${unreadClass} position-relative" data-message-id="${messageId}">
                        ${senderName}
                        ${content}
                        <div class="message-status small text-muted mt-1">
                            <span>${msg.At || msg.CreatedDate || ''}</span>
                            ${readStatus}
                        </div>
                        ${dropdownMenu}
                    </div>
                </div>
            `);
        });
    });

    // Attach event listeners
    $('.clickable-media').on('click', function () {
        const url = $(this).data('url');
        showMediaPreview(url);
    });

    // ✅ Initialize custom dropdowns
    initCustomDropdowns();

    $('.replace-media-btn').on('click', function (e) {
        e.preventDefault();
        const messageId = $(this).data('message-id');
        const type = $(this).data('type');
        const url = $(this).data('url');
        openReplaceModal(messageId, type, url);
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

function openReplaceModal(messageId, messageType, currentUrl) {
    historyState.currentMediaReplace = {
        messageId: messageId,
        messageType: messageType,
        currentUrl: currentUrl
    };

    // Show current media
    let currentPreview = '';
    if (messageType === 'image') {
        currentPreview = `<img src="${currentUrl}" class="img-fluid" alt="Current">`;
    } else if (messageType === 'video') {
        currentPreview = `<video src="${currentUrl}" controls class="w-100"></video>`;
    } else if (messageType === 'audio') {
        currentPreview = `<audio src="${currentUrl}" controls class="w-100"></audio>`;
    } else if (messageType === 'doc') {
        currentPreview = `<a href="${currentUrl}" target="_blank">View Current Document</a>`;
    }

    $('#currentMediaPreview').html(currentPreview);
    $('#newMediaPreview').hide();
    $('#replaceFileInput').val('');

    // ✅ Use Bootstrap 5 native modal
    const modalElement = document.getElementById('mediaReplaceModal');
    const modal = new bootstrap.Modal(modalElement);
    modal.show();
}

function previewNewMedia(file) {
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        let preview = '';
        if (file.type.startsWith('image/')) {
            preview = `<img src="${e.target.result}" class="img-fluid" alt="New">`;
        } else if (file.type.startsWith('video/')) {
            preview = `<video src="${e.target.result}" controls class="w-100"></video>`;
        } else if (file.type.startsWith('audio/')) {
            preview = `<audio src="${e.target.result}" controls class="w-100"></audio>`;
        } else {
            preview = `<p>File: ${file.name} (${(file.size / 1024).toFixed(2)} KB)</p>`;
        }

        $('#newMediaContent').html(preview);
        $('#newMediaPreview').show();
    };
    reader.readAsDataURL(file);
}

// Handle Media Replace Function
function handleMediaReplace() {
    const fileInput = document.getElementById('replaceFileInput');
    const file = fileInput.files[0];

    if (!file) {
        Swal.fire('Warning', 'Please select a file to replace', 'warning');
        return;
    }

    // Add file validation like in Chat.cshtml
    const allowedTypes = [
        "image/jpeg", "image/png", "image/gif", "image/webp",
        "video/mp4", "video/webm", "video/ogg",
        "audio/mpeg", "audio/wav", "audio/ogg",
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-powerpoint",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "text/plain"
    ];

    if (!allowedTypes.includes(file.type)) {
        Swal.fire({
            text: "File type not allowed.",
            icon: "warning",
            confirmButtonText: "Ok",
            customClass: { confirmButton: "btn btn-primary" }
        });
        return;
    }

    const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
    if (file.size > MAX_FILE_SIZE) {
        Swal.fire({
            text: "File size must be less than 10 MB.",
            icon: "warning",
            confirmButtonText: "Ok",
            customClass: { confirmButton: "btn btn-primary" }
        });
        return;
    }

    const formData = new FormData();
    formData.append('MessageId', historyState.currentMediaReplace.messageId);
    formData.append('MediaFile', file);
    formData.append('MessageType', historyState.currentMediaReplace.messageType);

    const token = localStorage.getItem('jwtToken');
    const url = sitePath + "api/UserChatAPI/ReplaceMedia";

    // Show loading indicator
    Swal.fire({
        title: 'Uploading...',
        text: 'Please wait while we replace the file',
        allowOutsideClick: false,
        allowEscapeKey: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });

    $.ajax({
        url: url,
        type: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        data: formData,
        processData: false,
        contentType: false,
        success: function (resp) {
            Swal.close();

            if (resp.StatusCode === 200) {
                // ✅ Close modal
                const modalElement = document.getElementById('mediaReplaceModal');
                const modal = bootstrap.Modal.getInstance(modalElement);
                modal.hide();

                Swal.fire({
                    icon: 'success',
                    title: 'Success',
                    text: 'Media replaced successfully',
                    timer: 1500,
                    showConfirmButton: false
                });

                // ✅ Reload messages to show updated media
                loadMessages(historyState.selectedChatId, historyState.selectedChatType);
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'Error',
                    text: resp.Message || 'Failed to replace media'
                });
            }
        },
        error: function (xhr, status, error) {
            Swal.close();
            console.error('Replace media error:', error);
            Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'An error occurred while replacing media. Please try again.'
            });
        }
    });
}

function showMediaPreview(url) {
    const ext = url.split('.').pop().toLowerCase();
    let content = '';

    if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
        content = `<img src="${url}" class="img-fluid" alt="Preview">`;
    } else if (['mp4', 'webm', 'ogg'].includes(ext)) {
        content = `<video src="${url}" controls class="w-100"></video>`;
    } else {
        content = `<p>Preview not available</p>`;
    }

    $('#mediaPreviewBody').html(content);

    // ✅ Use Bootstrap 5 native modal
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

// ✅ Add custom dropdown initialization function
function initCustomDropdowns() {
    document.querySelectorAll('.custom-dropdown .dropdown-toggle').forEach(btn => {
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            const parent = btn.closest('.custom-dropdown');
            document.querySelectorAll('.custom-dropdown').forEach(d => d !== parent && d.classList.remove('active'));
            parent.classList.toggle('active');
        });
    });
}

// ✅ Close dropdowns when clicking outside
document.addEventListener('click', () => {
    document.querySelectorAll('.custom-dropdown').forEach(d => d.classList.remove('active'));
});

// ✅ Edit message handler
$(document).on('click', '.edit-msg', function (e) {
    e.preventDefault();

    const messageId = $(this).data('message-id');
    editingMessageId = messageId;

    const msgObj = historyState.messages.find(m => (m.MessageId || m.Id) === messageId);

    if (!msgObj) return;

    // Set textarea value
    $('#editMessageInput').val(msgObj.Body || msgObj.MessageText);

    // Show Bootstrap modal
    const modalElement = document.getElementById('editMessageModal');
    const modal = new bootstrap.Modal(modalElement);
    modal.show();
});

// ✅ Save edited message
$('#saveEditMessage').on('click', function () {
    const newText = $('#editMessageInput').val().trim();
    if (!newText) {
        Swal.fire('Warning', 'Message cannot be empty.', 'warning');
        return;
    }

    if (!editingMessageId) return;

    editMessageApi(editingMessageId, newText, (success, msg) => {
        if (success) {
            // Update state
            const msgObj = historyState.messages.find(m => (m.MessageId || m.Id) === editingMessageId);
            if (msgObj) {
                msgObj.Body = newText;
                msgObj.MessageText = newText;
            }

            // Re-render messages
            renderMessages(historyState.messages);

            // Close modal
            const modalEl = document.getElementById('editMessageModal');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();
            editingMessageId = null;
        } else {
            Swal.fire('Error', msg || 'Failed to edit message', 'error');
        }
    });
});

// ✅ Edit message API call
function editMessageApi(messageId, newText, callback) {
    const token = localStorage.getItem('jwtToken');

    fetch(sitePath + 'api/UserChatAPI/EditMessage', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
            MessageId: messageId,
            MessageText: newText
        })
    })
        .then(res => res.json())
        .then(data => {
            if (data.success) {
                Swal.fire({
                    icon: 'success',
                    title: 'Message updated',
                    timer: 1000,
                    showConfirmButton: false
                });
                callback(true);
            } else {
                callback(false, data.message);
            }
        })
        .catch(err => {
            console.error('Edit message failed:', err);
            callback(false, err.message);
        });
}

// ✅ Delete message handler
$(document).on('click', '.delete-msg', function (e) {
    e.preventDefault();

    const messageId = $(this).data('message-id');

    Swal.fire({
        title: 'Delete Message?',
        text: 'This action cannot be undone.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Yes, delete it!',
        cancelButtonText: 'Cancel'
    }).then((result) => {
        if (result.isConfirmed) {
            deleteMessageApi(messageId, (success, msg) => {
                if (success) {
                    // Remove from state
                    historyState.messages = historyState.messages.filter(m => (m.MessageId || m.Id) !== messageId);

                    // Remove from DOM
                    $(`.message-bubble[data-message-id="${messageId}"]`).closest('.d-flex').remove();

                    console.log('Message deleted successfully');
                } else {
                    Swal.fire({
                        icon: 'error',
                        title: 'Delete Failed',
                        text: msg || 'Failed to delete message'
                    });
                }
            });
        }
    });
});

// ✅ Delete message API call
function deleteMessageApi(messageId, callback) {
    const token = localStorage.getItem('jwtToken');

    fetch(sitePath + 'api/UserChatAPI/DeleteMessage', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
            MessageId: messageId
        })
    })
        .then(res => res.json())
        .then(data => {
            if (data.success) {
                Swal.fire({
                    icon: 'success',
                    title: 'Message deleted',
                    timer: 1000,
                    showConfirmButton: false
                });
                callback(true);
            } else {
                callback(false, data.message);
            }
        })
        .catch(err => {
            console.error('Delete message failed:', err);
            callback(false, err.message);
        });
        
    // handle file previews before sending

    // Document file attachment with preview
    document.getElementById("fileDoc")?.addEventListener("change", function (e) {
        var file = e.target.files[0];

        if (file) {
            const fileSize = (file.size / 1024).toFixed(2);
            const fileSizeDisplay = fileSize > 1024
                ? (fileSize / 1024).toFixed(2) + ' MB'
                : fileSize + ' KB';

            const ext = file.name.split('.').pop().toLowerCase();
            let iconClass = 'bi-file-earmark-text text-primary';
            if (ext === 'pdf') iconClass = 'bi-file-earmark-pdf text-danger';
            else if (ext === 'doc' || ext === 'docx') iconClass = 'bi-file-earmark-word text-primary';
            else if (ext === 'xls' || ext === 'xlsx') iconClass = 'bi-file-earmark-excel text-success';
            else if (ext === 'ppt' || ext === 'pptx') iconClass = 'bi-file-earmark-ppt text-warning';

            const currentTime = new Date().toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            });

            const previewArea = document.querySelector(".chat-input");

            // Remove any existing preview
            const existingPreview = previewArea.querySelector(".file-preview");
            if (existingPreview) existingPreview.remove();

            const preview = document.createElement("div");
            preview.classList.add("file-preview", "file-preview-doc");
            preview.innerHTML = `
                <i class="bi ${iconClass}"></i>
                <div class="file-info">
                    <a href="#" class="file-name" title="${file.name}">${file.name}</a>
                    <div class="file-meta">
                        <span>${fileSizeDisplay}</span>
                        <span>${currentTime}</span>
                    </div>
                </div>
                <button class="btn btn-sm btn-outline-danger" id="removeAttachment" style="margin-left: auto;">×</button>
            `;
            previewArea.insertBefore(preview, previewArea.querySelector('.input-group'));

            document.getElementById("removeAttachment").onclick = () => {
                preview.remove();
                e.target.value = '';
            };
        }
    });

    // Image file attachment with preview
    document.getElementById("fileImage")?.addEventListener("change", function (e) {
        var file = e.target.files[0];

        if (file) {
            const currentTime = new Date().toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            });

            const previewArea = document.querySelector(".chat-input");

            // Remove any existing preview
            const existingPreview = previewArea.querySelector(".file-preview");
            if (existingPreview) existingPreview.remove();

            const preview = document.createElement("div");
            preview.classList.add("file-preview", "file-preview-image");
            preview.innerHTML = `
                <img src="${URL.createObjectURL(file)}" alt="Preview">
                <div class="file-meta text-end mt-2 pe-2" style="color: #666; font-size: 0.75rem;">${currentTime}</div>
                <button class="btn-close" id="removeAttachment" aria-label="Close"></button>
            `;
            previewArea.insertBefore(preview, previewArea.querySelector('.input-group'));

            document.getElementById("removeAttachment").onclick = () => {
                preview.remove();
                e.target.value = '';
            };
        }
    });

    // Video file attachment with preview
    document.getElementById("fileVideo")?.addEventListener("change", function (e) {
        var file = e.target.files[0];

        if (file) {
            const currentTime = new Date().toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            });

            const previewArea = document.querySelector(".chat-input");

            // Remove any existing preview
            const existingPreview = previewArea.querySelector(".file-preview");
            if (existingPreview) existingPreview.remove();

            const preview = document.createElement("div");
            preview.classList.add("file-preview", "file-preview-video");
            preview.innerHTML = `
                <video src="${URL.createObjectURL(file)}" controls></video>
                <div class="file-meta text-end mt-2 pe-2" style="color: #666; font-size: 0.75rem;">${currentTime}</div>
                <button class="btn-close" id="removeAttachment" aria-label="Close"></button>
            `;
            previewArea.insertBefore(preview, previewArea.querySelector('.input-group'));

            document.getElementById("removeAttachment").onclick = () => {
                preview.remove();
                e.target.value = '';
            };
        }
    });

    // Audio file attachment with preview
    document.getElementById("fileAudio")?.addEventListener("change", function (e) {
        var file = e.target.files[0];

        if (file) {
            const currentTime = new Date().toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            });

            const previewArea = document.querySelector(".chat-input");

            // Remove any existing preview
            const existingPreview = previewArea.querySelector(".file-preview");
            if (existingPreview) existingPreview.remove();

            const preview = document.createElement("div");
            preview.classList.add("file-preview", "file-preview-audio");
            preview.innerHTML = `
                <div class="d-flex align-items-center gap-2 mb-2">
                    <i class="bi bi-music-note-beamed fs-4 text-primary"></i>
                    <div class="flex-grow-1">
                        <div class="fw-semibold text-truncate" style="max-width: 200px;">${file.name}</div>
                    </div>
                    <button class="btn btn-sm btn-outline-danger" id="removeAttachment">×</button>
                </div>
                <audio src="${URL.createObjectURL(file)}" controls class="w-100"></audio>
                <div class="file-meta text-end mt-2" style="color: #666; font-size: 0.75rem;">${currentTime}</div>
            `;
            previewArea.insertBefore(preview, previewArea.querySelector('.input-group'));

            document.getElementById("removeAttachment").onclick = () => {
                preview.remove();
                e.target.value = '';
            };
        }
    });

    // UPDATE the SignalR MediaReplaced listener at the end of the file

    // Listen for media replacement via SignalR
    if (window.chatConnection && !window.chatConnection._mediaReplacedAttached) {
        window.chatConnection.on("MediaReplaced", (data) => {
            console.log("📁 Media replaced:", data);

            if (data && data.MessageId) {
                // Find and update the message in state
                const msg = historyState.messages.find(m => (m.MessageId || m.Id) === data.MessageId);
                if (msg) {
                    msg.Url = data.MediaUrl;
                    msg.MediaUrl = data.MediaUrl;
                    msg.NameFile = data.FileName;
                    msg.FileName = data.FileName;
                    msg.Size = data.FileSize;
                    msg.FileSize = data.FileSize;
                    msg.Type = data.MessageType; // ✅ Update the type!

                    // Re-render messages if we're viewing this chat
                    if (historyState.selectedChatId) {
                        renderMessages(historyState.messages);
                    }
                }
            }
        });

        window.chatConnection._mediaReplacedAttached = true;
    }
}