const state = {
    chats: [],
    activeChatId: null,
    messages: {},  
    me: { id: UserId }
};

let attachedFile = null;
let attachedType = null; // image, video, audio, doc

HRMSUtil.onDOMContentLoaded(function () {
    loadDataChatlist();
    console.log(DropDownsData);
    unspin();
    $('#searchChats').on('keyup', function () {
        const query = $(this).val().toLowerCase();

        if (!state.originalChats) {
            state.originalChats = [...state.chats];
        }

        if (!query) {
            state.chats = [...state.originalChats];
            renderChatList();
            return;
        }

        const filtered = state.originalChats.filter(chat => {
            const title = chat.Title?.toLowerCase() || '';
            return title.includes(query);
        });

        state.chats = filtered;
        renderChatList();
    });



});





function loadDataChatlist() {
    const url = sitePath + "api/UserChatAPI/chatlist"; 
    Ajax.get(url, function (resp) {
        if (resp.StatusCode === 200) {
            state.chats = resp.data || [];
            console.log(state.chats);
            if (state.chats.length > 0) {
                const firstChat = state.chats[0];
                if (firstChat && firstChat.Id) {
                    setActiveChat(firstChat.Id);    
                        firstChat.Unread = 0;
                    getMessages(firstChat.Id, firstChat.Type);
                }
            }
            renderChatList();
        } else {
            alert("Error occurred. Please contact your system administrator.");
        }
    });
}
//function scrollChatToBottom() {
//    requestAnimationFrame(() => {
//        const chatHistory = document.getElementById('chatHistory');
//        if (chatHistory) {
//            chatHistory.scrollTop = chatHistory.scrollHeight;
//        }
//    });
//}


// ===== Render chat list =====
function renderChatList() {
    const $list = $('#chatList').empty();
    state.chats.forEach(c => {
        const presence = c.Type === 'direct'
            ? `<span class="presence-dot ${c.Presence?.Online ? 'presence-online' : 'presence-offline'}" 
                    title="${c.Presence?.Online ? 'Online' : 'Last seen ' + (c.Presence?.LastSeen || '')}"></span>`
            : '<i class="bi bi-people text-primary me-2"></i>';

        const unreadBadge = c.Unread > 0 ? `<span class="badge rounded-pill bg-primary ms-2">${c.Unread}</span>` : '';
        const activeClass = c.Id === state.activeChatId ? 'active' : '';
        const avatar = c.Avatar || '/images/Revital-Health-mini.png';

        const item = `
            <div class="chat-item ${activeClass}" data-id="${c.Id}" data-type="${c.Type}">
                <div class="d-flex align-items-center">
                    <img src="${avatar}" class="rounded-circle me-2" width="44" height="44" alt="">
                    <div class="flex-grow-1">
                        <div class="d-flex justify-content-between">
                            <div class="truncate-1">${presence ||''}<strong>${c.Title}</strong></div>
                            <small class="text-muted">${c.LastAt || ''}</small>
                        </div>
                       <div class="d-flex justify-content-between align-items-center">
    <small class="text-muted text-truncate ms-3" style="max-width: calc(100% - 40px); overflow: hidden; display: block;">
        ${c.Last || ''}
    </small>
    ${unreadBadge}
</div>

                    </div>
                </div>
            </div>`;


        $list.append(item);
    });
}

// ===== Set active chat =====
// ===== Set active chat =====
function setActiveChat(chatId) {
    state.activeChatId = chatId;

    // Highlight active
    $('.chat-item').removeClass('active');
    $(`.chat-item[data-id="${chatId}"]`).addClass('active');

    // Find chat info
    const chat = state.chats.find(c => c.Id === chatId);
    if (chat) {
        // Update header
        $('#chatAvatar').attr('src', chat.Avatar || '/images/Revital-Health-mini.png');
        $('#chatTitle').text(chat.Title || 'Unknown');

        if (chat.Type === 'direct') {
            // Presence for direct chats
            if (chat.Presence?.Online) {
                $('#chatSubtitle').text('Online');
            } else if (chat.Presence?.LastSeen) {
                $('#chatSubtitle').text('Last seen ' + chat.Presence.LastSeen);
            } else {
                $('#chatSubtitle').text('Offline');
            }

            // Show user info panel
            $("#infoGroup").hide();
            $("#infoUser").show();
            showUserInfo(chat);

        } else {
            // When you set active chat
            const chat = state.chats.find(c => c.Id === chatId);

            if (chat) {
                // Parse MembersJson if it's still a string
                if (chat.MembersJson && typeof chat.MembersJson === "string") {
                    try {
                        chat.members = JSON.parse(chat.MembersJson);
                    } catch (e) {
                        console.error("Invalid MembersJson", e);
                    
                    }
                }

                // Now you can safely use chat.members as an array
                const memberCount = chat.members ? chat.members.length : 0;
                $('#chatSubtitle').text(`You and ${memberCount} other members`);

                // Render group info
                if (chat.Type === "group") {
                    renderGroupInfo(chat);
                }
            }

        }
    }
}

$('#chatList').on('click', '.chat-item', function () {
    const chatId = $(this).data('id');
    const type = $(this).data('type'); 
    console.log(chatId, type);
    $('.chat-item').removeClass('active');
    $(this).addClass('active');
    const chat = state.chats.find(c => String(c.Id) === String(chatId));
    if (chat) {
        chat.Unread = 0;
    }
    setActiveChat(chatId, type);
    getMessages(chatId, type);
    renderChatList();

});

function getMessages(chatId, type) {

    const url = sitePath + `api/UserChatAPI/GetMessages?chatId=${chatId}&type=${type}`;
    Ajax.get(url, function (resp) {
        if (resp.StatusCode === 200) {
            var messages = resp.data || [];
            console.log(messages);
            state.messages[chatId] = messages.map(m => ({
                id: m.MessageId,
                from: m.FromMe ? state.me.id : m.From,
                type: m.Type === "Document" ? 'doc' : m.Type.toLowerCase(),
                body: m.Body,
                url: m.Url,
                nameFile: m.NameFile,
                size: m.Size,
                name: m.Name,
                at: m.At,
                status: m.Status
            }));

            renderMessages(chatId);
         

        } else {
            alert("Error occurred. Please contact your system administrator.");
        }
    });
}

// Render messages dynamically
function renderMessages(chatId) {
    const list = state.messages[chatId] || [];
    const chat = state.chats.find(c => c.Id === chatId);
    const $h = $('#chatHistory').empty();

    if (!list.length) {
        $h.append('<div class="text-center text-muted mt-4">No messages yet</div>');
        return;
    }

    list.forEach(m => {
        const isMe = m.from === state.me.id;
        const side = isMe ? 'me' : 'them';
        let bodyHtml = '';
        console.log(m);
        if (m.type === 'text') {
            bodyHtml = `<div>${escapeHtml(m.body)}</div>`;
        } else if (m.type === 'image') {
            bodyHtml = `<div class="message-media"><img src="${m.url}" class="img-fluid clickable-media" data-url="${m.url}" alt=""></div>`;
        } else if (m.type === 'video') {
            bodyHtml = `<div class="message-media"><video src="${m.url}" controls></video></div>`;
        } else if (m.type === 'audio') {
            bodyHtml = `<div class="message-media"><audio src="${m.url}" controls></audio></div>`;
        } else if (m.type === 'doc') {
            bodyHtml = `
    <div class="message-doc">
      <i class="bi bi-file-earmark-text"></i>
      <a href="${m.url || '#'}" target="_blank" download>
        ${m.nameFile || 'document'}
      </a>
      <small class="text-muted">${m.size || ''}</small>
    </div>`;
        }

        console.log(m);
        const nameLabel = chat?.Type === 'group' && !isMe ? `<div class="text-muted small mb-1">${escapeHtml(m.name || '')}</div>` : '';
        const meta = `<div class="meta"><span>${m.at}</span> <span>${statusIcon(m.status, isMe)}</span></div>`;

        const bubble = `
<div class="bubble ${side} position-relative" data-message-id="${m.id}">
    ${nameLabel}
    ${bodyHtml}
    ${meta}

    <!--  <li><a class="dropdown-item reply-msg" href="#"><i class="bi bi-reply me-2 text-success"></i>Reply</a></li>  -->

    <!-- Custom Dropdown -->
    ${isMe ? `<div class="custom-dropdown chat-menu">
        <button class="dropdown-toggle btn btn-sm p-0" type="button">
            <i class="bi bi-three-dots-vertical"></i>
        </button>
        <ul class="dropdown-menu shadow-sm">
            ${isMe ? `
            <li><a class="dropdown-item edit-msg" href="#"><i class="bi bi-pencil me-2 text-primary"></i>Edit</a></li>
            <li><hr class="dropdown-divider"></li>
            <li><a class="dropdown-item delete-msg text-danger" href="#"><i class="bi bi-trash me-2"></i>Delete</a></li>
            ` : ''}
        </ul>
    </div>` : ''}
    
</div>`;

        const row = `<div class="d-flex ${isMe ? 'justify-content-end' : 'justify-content-start'} mb-1">${bubble}</div>`;
        $h.append(row);
    });
    initCustomDropdowns();
    $h.scrollTop($h.prop('scrollHeight'));
}

function sendMessage(fileId = null) {  
    const chatId = state.activeChatId;
    const chat = state.chats.find(c => c.Id === chatId);
    if (!chat) return;
    const messageInput = $('#messageInput').val().trim();
    const fileInput = document.querySelector(fileId);
    const file = fileInput?.files[0] || null;
    if (!messageInput && !file) {
        return;
    }
    if (file) {
        const validation = validateFile(file);
        if (!validation.valid) {
            Swal.fire({
                text: validation.message,
                icon: "warning",
                confirmButtonText: "Ok",
                customClass: { confirmButton: "btn btn-primary" }
            });
            return;
        }
    }
    const formData = new FormData();
    formData.append('SenderId', state.me.id);
    formData.append('ReceiverId', chat.Type === 'direct' ? chat.Id : '');
    formData.append('GroupId', chat.Type === 'group' ? chat.Id : '');
    formData.append('MessageType', file ? getFileType(file) : 'text');
    formData.append('MessageText', messageInput || '');
    if (file) formData.append('MediaFile', file);
    const token = localStorage.getItem('jwtToken');

    $.ajax({
        url: sitePath + "api/UserChatAPI/SendMessage",
        type: "POST",
        data: formData,
        processData: false,
        contentType: false,
        headers: {
            'Authorization': `Bearer ${token}`
        },
        beforeSend: function () {
            unspin();
        },
        success: function (response) {
            if (response.StatusCode === 200) {
                $('#messageInput').val('');
                $('#fileInput').val('');
                attachedFile = null;
                attachedType = null;
                document.querySelector(".file-preview")?.remove();

                ///getMessages(chatId, chat.Type);
            } else {
                Swal.fire({
                    text: response.Message || "Error occurred. Please contact your system administrator.",
                    icon: "error",
                    buttonsStyling: false,
                    confirmButtonText: "Ok",
                    allowEscapeKey: false,
                    allowOutsideClick: false,
                    customClass: {
                        confirmButton: "btn btn-primary",
                    },
                    didOpen: function () {
                        hideSpinner();
                    }
                });

                $('#messageInput').val('');
                $('#fileInput').val('');
                attachedFile = null;
                attachedType = null;
                document.querySelector(".file-preview")?.remove();
            }
        },
        error: function (err) {
            $('#messageInput').val('');
            $('#fileInput').val('');
            attachedFile = null;
            attachedType = null;
            document.querySelector(".file-preview")?.remove();
            console.log("Error", err);
        },
        complete: function () {
            hideSpinner();
        }
    });
}

function validateFile(file) {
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

    const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

    if (!file) {
        return { valid: false, message: "No file selected." };
    }
    if (!allowedTypes.includes(file.type)) {
        return { valid: false, message: "File type not allowed." };
    }
    if (file.size > MAX_FILE_SIZE) {
        return { valid: false, message: "File size must be less than 10 MB." };
    }
    return { valid: true };
}



$('#messageInput').on('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

if (window.chatConnection && !window.chatConnection._receiveMessageAttached) {
    window.chatConnection.on("ReceiveMessage", (message) => {
        console.log("📩 New message received:", message);

        if (!message || !message.MessageId) return;

        const activeId = String(state.activeChatId);
        const isCurrentChat =
            (!message.IsGroup && (activeId === String(message.ReceiverId) || activeId === String(message.SenderId))) ||
            (message.IsGroup && activeId === String(message.GroupId));

        if (isCurrentChat) {
            if (!state.messages[state.activeChatId]) {
                state.messages[state.activeChatId] = [];
            }
            state.messages[state.activeChatId].push(message);
            appendMessage(message);
        } else {
            const chatId = message.IsGroup ? message.GroupId : message.SenderId;
            const chat = state.chats.find(c => String(c.Id) === String(chatId));
            if (chat) {
                chat.Unread = (chat.Unread || 0) + 1;
                const typeIcon = {
                    image: "📷",
                    video: "🎥",
                    audio: "🎵",
                    doc: "📄"
                };
                const typeLabel = {
                    image: "Photo",
                    video: "Video",
                    audio: "Audio",
                    doc: "Document"
                };
                const type = message.MessageType?.toLowerCase();
                const icon = typeIcon[type] || "";
                const label = typeLabel[type] || "Message";

                // Use message text if available, otherwise show icon + label
                const previewText = message.MessageText || `${icon} ${label}`;

                chat.Last = previewText;
                chat.LastMessageType = message.MessageType || "text";
                chat.LastAt = new Date().toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "numeric",
                    hour12: true
                });


                state.chats = [
                    chat,
                    ...state.chats.filter(c => String(c.Id) !== String(chatId))
                ];

                renderChatList();
            }
        }
    });

    // ✅ Prevent duplicate listeners
    window.chatConnection._receiveMessageAttached = true;
}




//if (window.chatConnection) {
//    window.chatConnection.on("ReceiveMessage", (message) => {
//        console.log("📩 New message received:", message);

//        if (!message || !message.MessageId) return;

//        const activeId = String(state.activeChatId);
//        const isCurrentChat =
//            (!message.IsGroup && (activeId === String(message.ReceiverId) || activeId === String(message.SenderId))) ||
//            (message.IsGroup && activeId === String(message.GroupId));

//        if (isCurrentChat) {
           
//            if (!state.messages[state.activeChatId]) {
//                state.messages[state.activeChatId] = [];
//            }
//            state.messages[state.activeChatId].push(message);

//            appendMessage(message);
//            //markMessagesAsRead(state.activeChatId);
//        } else {
//            console.log("🔔 Message for another chat:", message);

//            const chatId = message.IsGroup ? message.GroupId : message.SenderId;
//            const chat = state.chats.find(c => String(c.Id) === String(chatId));
//            if (chat) {
//                chat.UnreadCount = (chat.UnreadCount || 0) + 1;
//                updateChatListUI(chat.Id, chat.UnreadCount);
//            }
//        }
//    });
//} else {
//    console.warn("⚠️ No SignalR connection found. window.chatConnection is undefined.");
//}




function appendMessage(m) {

    console.log(m);

    const $h = $('#chatHistory');
    const chat = state.chats.find(c => c.Id === state.activeChatId);
    const isMe = m.SenderId == state.me.id;
    const side = isMe ? 'me' : 'them';
    let bodyHtml = '';

    // Detect message type
    const type = m.MessageType.toLowerCase();

    if (type === 'text') {
        bodyHtml = `<div>${escapeHtml(m.MessageText || m.body)}</div>`;
    } else if (type === 'image') {
        bodyHtml = `<div class="message-media"><img src="${m.MediaUrl}" class="img-fluid clickable-media" data-url="${m.MediaUrl}" alt=""></div>`;
    } else if (type === 'video') {
        bodyHtml = `<div class="message-media"><video src="${m.MediaUrl}" controls></video></div>`;
    } else if (type === 'audio') {
        bodyHtml = `<div class="message-media"><audio src="${m.MediaUrl}" controls></audio></div>`;
    } else if (type === 'doc') {
        bodyHtml = `
  <div class="message-doc">
    <i class="bi bi-file-earmark-text"></i>
    <a href="${m.Url}" download target="_blank">
      ${m.FileName || 'document'}
    </a>
    <small class="text-muted">${m.FileSize|| ''}</small>
  </div>`;

    }

    // Optional group sender name
    const nameLabel = chat?.Type === 'group' && !isMe
        ? `<div class="text-muted small mb-1">${escapeHtml(m.Name || '')}</div>`
        : '';

    // Time + status
    const meta = `<div class="meta">
                    <span>${m.At || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    <span>${statusIcon(m.Status || m.Status, isMe)}</span>
                 </div>`;

    // Bubble layout
    const bubble = `
        <div class="bubble ${side}">
            ${nameLabel}
            ${bodyHtml}
            ${meta}
        </div>`;

    const row = `<div class="d-flex ${isMe ? 'justify-content-end' : 'justify-content-start'} mb-1">${bubble}</div>`;

    // Append new message and scroll down
    $h.append(row);
    $h.scrollTop($h.prop('scrollHeight'));
}

function markMessagesAsRead(chatId) {
    const token = localStorage.getItem('jwtToken');
    $.ajax({
        url: sitePath + `api/UserChatAPI/MarkAsRead?chatId=${chatId}`,
        type: "POST",
        headers: { 'Authorization': `Bearer ${token}` },
        success: function (resp) {
            // Optionally update UI read icons
            if (state.messages[chatId]) {
                state.messages[chatId].forEach(m => {
                    if (m.from !== state.me.id) m.status = 'read';
                });
                renderMessages(chatId);
            }
        }
    });
}
//helper
function escapeHtml(s) {
    return $('<div>').text(s || '').html();
}


function statusIcon(status, isMe) {
    console.log(status);

    if (!isMe) return ''; 

    if (status === 'sent') {
        return '<i class="bi bi-check"></i>';
    }
    if (status === 'delivered') {
        return '<i class="bi bi-check2-all"></i>';
    }
    if (status === 'read') {
        return '<i class="bi bi-check2-all text-primary"></i>';
    }
    return '';
}


function getFileType(file) {
    const type = file.type.split('/')[0];
    if (type === 'image') return 'image';
    if (type === 'video') return 'video';
    if (type === 'audio') return 'audio';
    return 'doc';
}



function renderGroupInfo(chat) {
    $("#infoGroup").show();
    $("#infoUser").hide();
    $("#groupTitle").text(chat.Title);
    $("#groupSubtitle").text(chat.GroupDescription || "");

    const $list = $("#groupMembers").empty();

    (chat.members || []).forEach(m => {
        const isOnline = m.IsOnline;
        const statusText = isOnline
            ? "Online"
            : (m.LastSeen ? "Last seen " + new Date(m.LastSeen).toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: 'numeric',
                hour12: true
            }) : "Offline");

        const presenceDot = `<span class="presence-dot ${isOnline ? 'presence-online' : 'presence-offline'} me-1"
            title="${statusText}"></span>`;

        const roleBadge = (m.UserRoles && m.UserRoles.includes("Admin"))
            ? '<span class="badge bg-primary ms-1">Admin</span>'
            : "";

        $list.append(`
            <li class="list-group-item d-flex align-items-center justify-content-between">
                <div class="d-flex align-items-center">
                    <img src="${m.ProfilePhotoUrl || '/images/Revital-Health-mini.png'}"
                         class="rounded-circle me-2 shadow-sm" width="40" height="40" alt="User">
                    <div>
                        <div class="fw-semibold">${m.FirstName} ${m.LastName} ${roleBadge}</div>
                        <small class="text-muted">${presenceDot}${statusText}</small>
                    </div>
                </div>
            </li>
        `);
    });
}


function showUserInfo(chat) {

    console.log(chat);

    $("#infoGroup").hide();
    $("#infoUser").show();
    $("#infoAvatar").attr("src", chat.Avatar || "https://via.placeholder.com/120");
    $("#infoName").text(chat.Title || "—");

    // ✅ Add presence dot
    let presenceDot = '';
    let presenceText = '';

    if (chat.Presence.Online) {
        presenceDot = '<span class="presence-dot presence-online me-1" title="Online"></span>';
        presenceText = 'Online';
    } else if (chat.Presence.LastSeen) {
        const lastSeenFormatted = chat.Presence.LastSeen;
        presenceDot = `<span class="presence-dot presence-offline me-1" title="Last seen ${lastSeenFormatted}"></span>`;
        presenceText = `Last seen ${lastSeenFormatted}`;
    } else {
        presenceDot = '<span class="presence-dot presence-offline me-1" title="Offline"></span>';
        presenceText = 'Offline';
    }

    $("#infoPresence").html(`${presenceDot}${presenceText}`);

    let departments = [];
    if (chat.Departments && typeof chat.Departments === "string") {
        try { departments = JSON.parse(chat.Departments); } catch { }
    }
    $("#infoDepartment").text(departments.map(d => d.value).join(", ") || "—");

    let sites = [];
    if (chat.Sites && typeof chat.Sites === "string") {
        try { sites = JSON.parse(chat.Sites); } catch { }
    }
    $("#infoLocation").text(sites.map(s => s.value).join(", ") || "—");

    if (chat.DepartmentsSubCategories) {
        let subs = [];
        try { subs = JSON.parse(chat.DepartmentsSubCategories); } catch { }
        if (subs.length) {
            $("#infoDepartment").append(" (" + subs.map(sc => sc.value).join(", ") + ")");
        }
    }
}

$('#attachImage').click(() => $('#fileImage').click());
$('#attachVideo').click(() => $('#fileVideo').click());
$('#attachAudio').click(() => $('#fileAudio').click());
$('#attachDoc').click(() => $('#fileDoc').click());


//$('#fileImage').on('change', function () {
//    const f = this.files[0]; if (!f) return;
//    let fileId = "#fileImage";
//    sendMessage(fileId);
//    //const url = URL.createObjectURL(f);
//    //const chatId = state.activeChatId; if (!chatId) return;
//    //const msg = { id: Date.now(), from: state.me.id, type: 'image', url, at: timeNow(), status: 'sent' };
//    //appendOutgoingMessage(f);
//    this.value = '';
//});


//$('#fileVideo').on('change', function () {
//    const f = this.files[0]; if (!f) return;
//    let fileId = "#fileVideo";
//    sendMessage(fileId);
//    //const url = URL.createObjectURL(f);
//    //const chatId = state.activeChatId; if (!chatId) return;
//    //const msg = { id: Date.now(), from: state.me.id, type: 'video', url, at: timeNow(), status: 'sent' };
//    //appendOutgoingMessage(chatId, msg);
//    this.value = '';
//});
//$('#fileAudio').on('change', function () {
//    const f = this.files[0]; if (!f) return;
//    let fileId = "#fileAudio";
//    sendMessage(fileId);
//    //const url = URL.createObjectURL(f);
//    //const chatId = state.activeChatId; if (!chatId) return;
//    //const msg = { id: Date.now(), from: state.me.id, type: 'audio', url, at: timeNow(), status: 'sent' };
//    //appendOutgoingMessage(chatId, msg);
//    this.value = '';
//});
//$('#fileDoc').on('change', function () {
//    const f = this.files[0]; if (!f) return;
//    let fileId = "#fileDoc";
//    sendMessage(fileId);
//    //const chatId = state.activeChatId; if (!chatId) return;
//    //const msg = { id: Date.now(), from: state.me.id, type: 'doc', nameFile: f.name, size: formatSize(f.size), at: timeNow(), status: 'sent' };
//    //appendOutgoingMessage(chatId, msg);
//    this.value = '';
//});


document.addEventListener('DOMContentLoaded', function () {
    const btn = document.getElementById('emojiBtn');
    const input = document.getElementById('messageInput');

    if (!btn || !input) return; // safety check

    const wrapper = document.createElement('div');
    wrapper.id = 'emojiWrapper';
    wrapper.style.cssText = `
            position: absolute;
            display: none;
            z-index: 2000;
            background: #fff;
            border-radius: 10px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        `;

    const header = document.createElement('div');
    header.style.cssText = `
            display: flex;
            justify-content: flex-end;
            background: #f8f9fa;
            border-bottom: 1px solid #ddd;
            border-radius: 10px 10px 0 0;
            padding: 4px 8px;
        `;
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '❌';
    closeBtn.className = 'btn btn-sm btn-light';
    closeBtn.style.border = 'none';
    closeBtn.style.fontSize = '16px';
    header.appendChild(closeBtn);

    const picker = document.createElement('emoji-picker');
    picker.id = 'emojiPicker';
    picker.style.borderRadius = '0 0 10px 10px';

    wrapper.appendChild(header);
    wrapper.appendChild(picker);
    document.body.appendChild(wrapper);

    function insertAtCaret(el, text) {
        const start = el.selectionStart ?? el.value.length;
        const end = el.selectionEnd ?? start;
        const val = el.value;
        el.value = val.slice(0, start) + text + val.slice(end);
        const pos = start + text.length;
        el.setSelectionRange(pos, pos);
        el.focus();
    }

    function showPicker() {
        const rect = btn.getBoundingClientRect();
        const pickerHeight = 400;
        const offsetY = 10;

        let top = window.scrollY + rect.top - pickerHeight - offsetY;
        if (top < window.scrollY + 10) {
            top = window.scrollY + rect.bottom + offsetY;
        }

        const left = window.scrollX + rect.left;
        wrapper.style.top = `${top}px`;
        wrapper.style.left = `${left}px`;
        wrapper.style.display = 'block';
    }

    function hidePicker() {
        wrapper.style.display = 'none';
    }

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (wrapper.style.display === 'block') hidePicker();
        else showPicker();
    });

    picker.addEventListener('emoji-click', (e) => {
        insertAtCaret(input, e.detail.unicode);
    });

    document.addEventListener('click', (e) => {
        if (!wrapper.contains(e.target) && e.target !== btn) hidePicker();
    });

    closeBtn.addEventListener('click', hidePicker);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') hidePicker();
    });

    window.addEventListener('scroll', () => {
        if (wrapper.style.display === 'block') showPicker();
    }, true);

    window.addEventListener('resize', () => {
        if (wrapper.style.display === 'block') showPicker();
    });
});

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

document.addEventListener('click', () => {
    document.querySelectorAll('.custom-dropdown').forEach(d => d.classList.remove('active'));
});

let editingMessageId = null;

$(document).on('click', '.edit-msg', function (e) {
    e.preventDefault();

    const bubble = $(this).closest('.bubble');
    editingMessageId = bubble.data('message-id');
    console.log(editingMessageId);
    const chatId = state.activeChatId;
    const msgObj = state.messages[chatId].find(m => m.id === editingMessageId);

    console.log(msgObj);

    if (!msgObj) return;

    // Set textarea value
    $('#editMessageInput').val(msgObj.body);

    // Show Bootstrap modal
    const modal = new bootstrap.Modal(document.getElementById('editMessageModal'));
    modal.show();
});

$('#saveEditMessage').on('click', function () {
    const newText = $('#editMessageInput').val().trim();
    if (!newText) return alert('Message cannot be empty.');

    const chatId = state.activeChatId;
    if (!editingMessageId) return;

    editMessageApi(editingMessageId, newText, (success, msg) => {
        if (success) {
            // Update state
            const msgObj = state.messages[chatId].find(m => m.id === editingMessageId);
            if (msgObj) msgObj.body = newText;

            // Re-render messages
            renderMessages(chatId);

            // Close modal
            const modalEl = document.getElementById('editMessageModal');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();
            editingMessageId = null;
        } else {
            alert(msg || 'Failed to edit message');
        }
    });
});

function editMessageApi(messageId, newText, callback) {
    const token = localStorage.getItem('jwtToken');

    fetch('/api/UserChatAPI/EditMessage', {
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


$(document).on('click', '.delete-msg', function (e) {
    e.preventDefault();
    const bubble = $(this).closest('.bubble');
    const messageId = bubble.data('message-id');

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
                    const chatId = state.activeChatId;
                    state.messages[chatId] = state.messages[chatId].filter(m => m.id !== messageId);
                    bubble.closest('.d-flex').remove();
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
}

if (window.chatConnection && !window.chatConnection._messageDeletedAttached) {
    window.chatConnection.on("MessageDeleted", (data) => {
        console.log("🗑️ Message deleted:", data);
        
        if (data && data.MessageId) {
            // Remove from current chat if it's visible
            const chatId = state.activeChatId;
            if (chatId && state.messages[chatId]) {
                state.messages[chatId] = state.messages[chatId].filter(m => m.id !== data.MessageId);
                
                // Remove from DOM
                $(`.bubble[data-message-id="${data.MessageId}"]`).closest('.d-flex').remove();
            }
        }
    });
    
    window.chatConnection._messageDeletedAttached = true;
}

// When file is chosen (for image)
document.getElementById("fileImage").addEventListener("change", function (e) {
    var file = e.target.files[0];
    attachedFile = "#fileImage";
    attachedType = "image";

    if (file) {
        const previewArea = document.querySelector(".chat-input");
        const preview = document.createElement("div");
        preview.classList.add("file-preview");
        preview.innerHTML = `
            <img src="${URL.createObjectURL(file)}" width="80" class="rounded mt-2" />
            <button class="btn btn-sm btn-outline-danger ms-2" id="removeAttachment">×</button>
        `;
        previewArea.appendChild(preview);

        document.getElementById("removeAttachment").onclick = () => {
            preview.remove();
            attachedFile = null;
            attachedType = null;
            e.target.value = '';
        };
    }
});

// Video file attachment
document.getElementById("fileVideo").addEventListener("change", function (e) {
    var file = e.target.files[0];
    attachedFile = "#fileVideo";
    attachedType = "video";

    if (file) {
        const previewArea = document.querySelector(".chat-input");
        const preview = document.createElement("div");
        preview.classList.add("file-preview");
        preview.innerHTML = `
            <video src="${URL.createObjectURL(file)}" width="120" height="80" class="rounded mt-2" controls></video>
            <button class="btn btn-sm btn-outline-danger ms-2" id="removeAttachment">×</button>
        `;
        previewArea.appendChild(preview);

        document.getElementById("removeAttachment").onclick = () => {
            preview.remove();
            attachedFile = null;
            attachedType = null;
            e.target.value = '';
        };
    }
});

// Audio file attachment
document.getElementById("fileAudio").addEventListener("change", function (e) {
    var file = e.target.files[0];
    attachedFile = "#fileAudio";
    attachedType = "audio";

    if (file) {
        const previewArea = document.querySelector(".chat-input");
        const preview = document.createElement("div");
        preview.classList.add("file-preview");
        preview.innerHTML = `
            <div class="d-flex align-items-center mt-2 p-2 border rounded bg-light">
                <i class="bi bi-music-note-beamed fs-4 text-primary me-2"></i>
                <div class="flex-grow-1">
                    <div class="fw-semibold text-truncate" style="max-width: 200px;">${file.name}</div>
                    <audio src="${URL.createObjectURL(file)}" controls class="w-100 mt-1" style="height: 30px;"></audio>
                </div>
                <button class="btn btn-sm btn-outline-danger ms-2" id="removeAttachment">×</button>
            </div>
        `;
        previewArea.appendChild(preview);

        document.getElementById("removeAttachment").onclick = () => {
            preview.remove();
            attachedFile = null;
            attachedType = null;
            e.target.value = '';
        };
    }
});

// Document file attachment
document.getElementById("fileDoc").addEventListener("change", function (e) {
    var file = e.target.files[0];
    attachedFile = "#fileDoc";
    attachedType = "doc";

    if (file) {
        const fileSize = (file.size / 1024).toFixed(2); // KB
        const fileSizeDisplay = fileSize > 1024 
            ? (fileSize / 1024).toFixed(2) + ' MB' 
            : fileSize + ' KB';
        
        // Get file extension icon
        const ext = file.name.split('.').pop().toLowerCase();
        let iconClass = 'bi-file-earmark-text';
        if (ext === 'pdf') iconClass = 'bi-file-earmark-pdf';
        else if (ext === 'doc' || ext === 'docx') iconClass = 'bi-file-earmark-word';
        else if (ext === 'xls' || ext === 'xlsx') iconClass = 'bi-file-earmark-excel';
        else if (ext === 'ppt' || ext === 'pptx') iconClass = 'bi-file-earmark-ppt';

        const previewArea = document.querySelector(".chat-input");
        const preview = document.createElement("div");
        preview.classList.add("file-preview");
        preview.innerHTML = `
            <div class="d-flex align-items-center mt-2 p-2 border rounded bg-light">
                <i class="bi ${iconClass} fs-3 text-primary me-3"></i>
                <div class="flex-grow-1">
                    <div class="fw-semibold text-truncate" style="max-width: 200px;" title="${file.name}">${file.name}</div>
                    <small class="text-muted">${fileSizeDisplay}</small>
                </div>
                <button class="btn btn-sm btn-outline-danger ms-2" id="removeAttachment">×</button>
            </div>
        `;
        previewArea.appendChild(preview);

        document.getElementById("removeAttachment").onclick = () => {
            preview.remove();
            attachedFile = null;
            attachedType = null;
            e.target.value = '';
        };
    }
});

// Send button click handler
document.getElementById("sendBtn").addEventListener("click", function () {
    const messageText = document.getElementById("messageInput").value.trim();

    if (!messageText && !attachedFile) {
        Swal.fire("Please enter a message or attach a file.");
        return;
    }

    sendMessage(attachedFile);
});
