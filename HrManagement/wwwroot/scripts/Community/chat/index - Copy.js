const state = {
    chats: [],
    activeChatId: null,
    messages: {},  
    me: { id: UserId }
};

HRMSUtil.onDOMContentLoaded(function () {
    loadDataChatlist();
    console.log(DropDownsData);
    unspin();
});

function loadDataChatlist() {
    const url = sitePath + "api/UserChatAPI/chatlist"; 
    Ajax.get(url, function (resp) {
        if (resp.StatusCode === 200) {
            state.chats = resp.data || [];
            console.log(state.chats);
            renderChatList();
          
            if (state.chats.length > 0) {
                const firstChat = state.chats[0];
                if (firstChat && firstChat.Id) {
                    setActiveChat(firstChat.Id);
                    getMessages(firstChat.Id, firstChat.Type);
                }
            }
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
    <small class="text-muted text-truncate" style="max-width: calc(100% - 40px); overflow: hidden; display: block;">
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
    setActiveChat(chatId);
    getMessages(chatId, type);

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

        if (m.type === 'text') {
            bodyHtml = `<div>${escapeHtml(m.body)}</div>`;
        } else if (m.type === 'image') {
            bodyHtml = `<div class="message-media"><img src="${m.url}" class="img-fluid clickable-media" data-url="${m.url}" alt=""></div>`;
        } else if (m.type === 'video') {
            bodyHtml = `<div class="message-media"><video src="${m.url}" controls></video></div>`;
        } else if (m.type === 'audio') {
            bodyHtml = `<div class="message-media"><audio src="${m.url}" controls></audio></div>`;
        } else if (m.type === 'doc') {
            bodyHtml = `<div class="message-doc"><i class="bi bi-file-earmark-text"></i> <span>${m.nameFile || 'document'}</span> <small class="text-muted">${m.size || ''}</small></div>`;
        }

        const nameLabel = chat?.Type === 'group' && !isMe ? `<div class="text-muted small mb-1">${escapeHtml(m.name || '')}</div>` : '';
        const meta = `<div class="meta"><span>${m.at}</span> <span>${statusIcon(m.status, isMe)}</span></div>`;
        const bubble = `
            <div class="bubble ${side}">
                ${nameLabel}
                ${bodyHtml}
                ${meta}
            </div>`;
        const row = `<div class="d-flex ${isMe ? 'justify-content-end' : 'justify-content-start'} mb-1">${bubble}</div>`;
        $h.append(row);
    });

    //$h.scrollTop($h.prop('scrollHeight'));
}

function sendMessage() {
   
    const chatId = state.activeChatId;
    const chat = state.chats.find(c => c.Id === chatId);
    if (!chat) return;

    const messageInput = $('#messageInput').val().trim();
    const fileInput = document.querySelector('#fileInput');
    const file = fileInput?.files[0] || null;

    if (!messageInput && !file) {
        alert('Please enter a message or select a file.');
        return;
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
            }
        },
        error: function (err) {
            console.log("Error", err);
        },
        complete: function () {
            hideSpinner();
        }
    });
}

$('#messageInput').on('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

$('#sendBtn').on('click', function () {
    sendMessage();
});


if (window.chatConnection) {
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
            //markMessagesAsRead(state.activeChatId);
        } else {
            console.log("🔔 Message for another chat:", message);

            const chatId = message.IsGroup ? message.GroupId : message.SenderId;
            const chat = state.chats.find(c => String(c.Id) === String(chatId));
            if (chat) {
                chat.UnreadCount = (chat.UnreadCount || 0) + 1;
                updateChatListUI(chat.Id, chat.UnreadCount);
            }
        }
    });
} else {
    console.warn("⚠️ No SignalR connection found. window.chatConnection is undefined.");
}




function appendMessage(m) {
    const $h = $('#chatHistory');
    const chat = state.chats.find(c => c.Id === state.activeChatId);
    const isMe = m.SenderId == state.me.id;
    const side = isMe ? 'me' : 'them';
    let bodyHtml = '';

    // Detect message type
    const type = (m.MessageType || m.type || 'text').toLowerCase();

    if (type === 'text') {
        bodyHtml = `<div>${escapeHtml(m.MessageText || m.body)}</div>`;
    } else if (type === 'image') {
        bodyHtml = `<div class="message-media"><img src="${m.Url || m.url}" class="img-fluid clickable-media" data-url="${m.Url || m.url}" alt=""></div>`;
    } else if (type === 'video') {
        bodyHtml = `<div class="message-media"><video src="${m.Url || m.url}" controls></video></div>`;
    } else if (type === 'audio') {
        bodyHtml = `<div class="message-media"><audio src="${m.Url || m.url}" controls></audio></div>`;
    } else if (type === 'doc') {
        bodyHtml = `<div class="message-doc"><i class="bi bi-file-earmark-text"></i> 
                        <span>${m.FileName || m.nameFile || 'document'}</span> 
                        <small class="text-muted">${m.FileSize || m.size || ''}</small>
                    </div>`;
    }

    // Optional group sender name
    const nameLabel = chat?.Type === 'group' && !isMe
        ? `<div class="text-muted small mb-1">${escapeHtml(m.Name || '')}</div>`
        : '';

    // Time + status
    const meta = `<div class="meta">
                    <span>${m.At || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    <span>${statusIcon(m.Status || m.status, isMe)}</span>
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
        const isOnline = m.IsOnline
            ? "Online"
            : (m.LastSeen ? "Last seen " + new Date(m.LastSeen).toLocaleString() : "Offline");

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
                        <small class="text-muted">${isOnline}</small>
                    </div>
                </div>
            </li>
        `);
    });
}

function showUserInfo(chat) {
    $("#infoGroup").hide();
    $("#infoUser").show();
    $("#infoAvatar").attr("src", chat.Avatar || "https://via.placeholder.com/120");
    $("#infoName").text(chat.Title || "—");

    if (chat.Online) {
        $("#infoPresence").text("Online");
    } else if (chat.LastSeen) {
        $("#infoPresence").text("Last seen " + new Date(chat.LastSeen).toLocaleString());
    } else {
        $("#infoPresence").text("Offline");
    }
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
