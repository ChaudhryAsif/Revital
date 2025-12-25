let recipientsList = [];
let recipientCounter = 0;
let employeesList = [];
let signingOrderEnabled = true;
let primaryRecipientEmail = null; // ✅ NEW: Track the first added recipient's email

//// un-comment to update signature updateSignatureDropdowns();

// Initialize recipients module
const initRecipients = async () => {

    // Load employees for dropdown
    await loadEmployees();

    // Initialize event listeners
    initRecipientEventListeners();

    // Load recipients if editing existing template
    const urlParams = new URLSearchParams(window.location.search);
    const templateId = urlParams.get('id');
    if (templateId) {
        await loadRecipients(parseInt(templateId));
    }
};

// Load employees from API
async function loadEmployees() {
    try {
        const response = await fetch('/api/template/employees');
        const data = await response.json();

        if (data.StatusCode === 200) {
            employeesList = data.Employees || [];
        }
    } catch (error) {
        console.error('Error loading employees:', error);
    }
}

async function loadRecipients(templateId) {
    try {
        const response = await fetch(`/api/template/${templateId}/recipients`);
        const data = await response.json();

        if (data.StatusCode === 200) {
            recipientsList = data.Recipients || [];

            // ✅ NEW: Set primary recipient email from loaded data
            if (recipientsList.length > 0) {
                // Check if any recipient has IsPrimary flag, otherwise use first one
                const primaryRecipient = recipientsList.find(r => r.IsPrimary);
                primaryRecipientEmail = primaryRecipient ? primaryRecipient.Email : recipientsList[0].Email;
            }

            renderRecipientsList();

            // Update all signature "To be signed by" dropdowns
            updateSignatureDropdowns();
        }
    } catch (error) {
        console.error('Error loading recipients:', error);
    }
}

// Initialize event listeners
function initRecipientEventListeners() {
    // Tab switching
    $(document).on('click', '.sidebar-tab-btn', function () {
        $('.sidebar-tab-btn').removeClass('active').css({
            'border-bottom-color': 'transparent',
            'color': '#6b7280'
        });

        $(this).addClass('active').css({
            'border-bottom-color': '#3b82f6',
            'color': '#3b82f6'
        });

        const tab = $(this).data('tab');
        $('.tab-content').hide();

        if (tab === 'elements') {
            $('#elementsTab').show();
        } else if (tab === 'recipients') {
            $('#recipientsTab').show();
        }
    });

    // Add recipient button
    $(document).on('click', '#btnAddRecipient', function () {
        showAddRecipientModal();
    });

    // NEW: Listen to signing order checkbox changes
    $(document).on('change', '#setSigningOrder', function () {
        signingOrderEnabled = $(this).is(':checked');

        // Re-render to show/hide order badges
        renderRecipientsList();
    });
}

// show recipient modal to select employee's
function showAddRecipientModal() {
    let employeeOptions = '';
    employeesList.forEach(emp => {
        employeeOptions += `<option value="${emp.Id}" data-name="${emp.Name}" data-email="${emp.Email}">${emp.Name} (${emp.Email})</option>`;
    });

    const modalHtml = `
        <div id="addRecipientModal" class="modal" style="display: flex; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.5); z-index: 10000; align-items: center; justify-content: center; backdrop-filter: blur(2px);">
            <div class="modal-content" style="max-width: 500px; width: 90%; background: white; border-radius: 12px; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04); animation: modalSlideIn 0.3s ease-out;">
                <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; padding: 24px 24px 16px 24px; border-bottom: 1px solid #e5e7eb;">
                    <div>
                        <h3 style="margin: 0 0 4px 0; font-size: 18px; font-weight: 600; color: #111827;">Add Recipient</h3>
                        <p style="margin: 0; font-size: 13px; color: #6b7280;">Select an employee to add as a recipient</p>
                    </div>
                    <button class="btn-close-recipient-modal" style="background: #f3f4f6; border: none; width: 32px; height: 32px; border-radius: 6px; cursor: pointer; color: #6b7280; display: flex; align-items: center; justify-content: center; transition: all 0.2s;">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body" style="padding: 24px;">
                    <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151; font-size: 14px;">
                        <i class="fas fa-user" style="margin-right: 6px; color: #6b7280;"></i>
                        Select Employee
                    </label>
                    
                    <!-- Search Input -->
                    <div style="position: relative; margin-bottom: 12px;">
                        <input type="text" 
                               id="employeeSearchInput" 
                               placeholder="Search by name or email..." 
                               style="width: 100%; padding: 10px 16px 10px 38px; border: 2px solid #e5e7eb; border-radius: 8px; font-size: 14px; transition: all 0.2s;">
                        <i class="fas fa-search" style="position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: #9ca3af; font-size: 14px;"></i>
                    </div>
                    
                    <select id="recipientSelect" 
                            size="8" 
                            class="form-select" 
                            style="width: 100%; padding: 8px; border: 2px solid #e5e7eb; border-radius: 8px; margin-bottom: 20px; font-size: 14px; cursor: pointer; transition: all 0.2s; background: white; height: 240px; overflow-y: auto;">
                        ${employeeOptions}
                    </select>
                    
                    <div style="display: flex; justify-content: flex-end; gap: 10px;">
                        <button class="btn-cancel-recipient" style="padding: 10px 20px; background: white; border: 2px solid #e5e7eb; border-radius: 8px; color: #374151; font-weight: 500; cursor: pointer; transition: all 0.2s; font-size: 14px;">
                            Cancel
                        </button>
                        <button class="btn-confirm-recipient" style="padding: 10px 24px; background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); border: none; border-radius: 8px; color: white; font-weight: 500; cursor: pointer; transition: all 0.2s; font-size: 14px; box-shadow: 0 2px 4px rgba(59, 130, 246, 0.2);">
                            <i class="fas fa-plus-circle" style="margin-right: 6px;"></i>
                            Add Recipient
                        </button>
                    </div>
                </div>
            </div>
        </div>
        
        <style>
            @keyframes modalSlideIn {
                from {
                    opacity: 0;
                    transform: translateY(-20px) scale(0.95);
                }
                to {
                    opacity: 1;
                    transform: translateY(0) scale(1);
                }
            }
            
            .btn-close-recipient-modal:hover {
                background: #e5e7eb !important;
                color: #374151 !important;
            }
            
            #employeeSearchInput:focus {
                outline: none;
                border-color: #3b82f6;
                box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
            }
            
            #recipientSelect:focus {
                outline: none;
                border-color: #3b82f6;
                box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
            }
            
            #recipientSelect option {
                padding: 8px 12px;
                cursor: pointer;
                border-radius: 4px;
                margin: 2px 0;
            }
            
            #recipientSelect option:hover {
                background: #f3f4f6;
            }
            
            .btn-cancel-recipient:hover {
                background: #f9fafb !important;
                border-color: #d1d5db !important;
            }
            
            .btn-confirm-recipient:hover {
                transform: translateY(-1px);
                box-shadow: 0 4px 6px rgba(59, 130, 246, 0.3);
            }
        </style>
    `;

    $('#addRecipientModal').remove();
    $('body').append(modalHtml);

    // Initialize search functionality
    $('#employeeSearchInput').on('input', function () {
        const searchTerm = $(this).val().toLowerCase().trim();
        const $select = $('#recipientSelect');

        $select.find('option').each(function () {
            const $option = $(this);
            const text = $option.text().toLowerCase();

            if (searchTerm === '' || text.includes(searchTerm)) {
                $option.show();
            } else {
                $option.hide();
            }
        });

        // Auto-select first visible option (excluding placeholder)
        const $firstVisible = $select.find('option:visible:not([value=""])').first();
        if ($firstVisible.length > 0) {
            $firstVisible.prop('selected', true);
        }
    });

    // Allow double-click to select
    $('#recipientSelect').on('dblclick', function () {
        $('.btn-confirm-recipient').click();
    });

    // Unbind previous handlers to prevent multiple calls
    $(document).off('click', '.btn-close-recipient-modal, .btn-cancel-recipient');
    $(document).off('click', '.btn-confirm-recipient');
    $(document).off('click', '#addRecipientModal');

    // Close handlers
    $(document).on('click', '.btn-close-recipient-modal, .btn-cancel-recipient', function () {
        $('#addRecipientModal').fadeOut(200, function () {
            $(this).remove();
        });
    });

    // Confirm add
    $(document).on('click', '.btn-confirm-recipient', function () {
        const $selected = $('#recipientSelect option:selected');
        const employeeId = $selected.val();

        if (!employeeId) {
            Swal.fire({
                text: 'Please select an employee',
                icon: 'warning',
                confirmButtonText: 'Ok'
            });
            return;
        }

        // Extract data properly from data attributes
        const employeeName = $selected.data('name');
        const employeeEmail = $selected.data('email');

        // Validate data before adding
        if (!employeeName || !employeeEmail) {
            Swal.fire({
                text: 'Invalid employee data. Please try again.',
                icon: 'error',
                confirmButtonText: 'Ok'
            });
            return;
        }

        const employee = {
            Id: 0,
            Name: employeeName,
            Email: employeeEmail,
            SigningOrder: recipientsList.length + 1,
            Status: 'Pending'
        };

        addRecipient(employee);

        $('#addRecipientModal').fadeOut(200, function () {
            $(this).remove();
        });
    });

    // Close on backdrop click
    $(document).on('click', '#addRecipientModal', function (e) {
        if ($(e.target).is('#addRecipientModal')) {
            $(this).fadeOut(200, function () {
                $(this).remove();
            });
        }
    });

    // Focus search input on modal open
    setTimeout(() => {
        $('#employeeSearchInput').focus();
    }, 100);
}

// Add recipient to list
function addRecipient(employee) {
    const normalizedEmail = (employee.Email || '').toLowerCase().trim();

    // Check if email is empty
    if (!normalizedEmail) {
        Swal.fire({
            text: "Invalid recipient email address.",
            icon: "error",
            confirmButtonText: "Ok"
        });
        return;
    }

    // Case-insensitive duplicate check
    const exists = recipientsList.find(r =>
        (r.Email || '').toLowerCase().trim() === normalizedEmail
    );

    if (exists) {
        Swal.fire({
            text: "This recipient is already added.",
            icon: "warning",
            confirmButtonText: "Ok"
        });
        return;
    }

    // Add recipient with proper data
    recipientsList.push({
        Id: 0,
        Name: employee.Name || 'Unknown',
        Email: employee.Email,
        SigningOrder: recipientsList.length + 1,
        Status: 'Pending'
    });

    // ✅ NEW: Set first recipient as primary
    if (recipientsList.length === 1) {
        primaryRecipientEmail = employee.Email;
    }

    renderRecipientsList();
    updateSignatureDropdowns();
}

// Remove recipient from list
function removeRecipient(index) {
    const removedRecipient = recipientsList[index];
    recipientsList.splice(index, 1);

    // ✅ NEW: If primary recipient is removed, set new first recipient as primary
    if (removedRecipient.Email === primaryRecipientEmail && recipientsList.length > 0) {
        primaryRecipientEmail = recipientsList[0].Email;
    } else if (recipientsList.length === 0) {
        primaryRecipientEmail = null;
    }

    // Reorder remaining recipients
    recipientsList.forEach((recipient, idx) => {
        recipient.SigningOrder = idx + 1;
    });

    renderRecipientsList();
    updateSignatureDropdowns();
}

// Move recipient up in order
function moveRecipientUp(index) {
    if (index === 0) return;

    const temp = recipientsList[index];
    recipientsList[index] = recipientsList[index - 1];
    recipientsList[index - 1] = temp;

    // Update signing orders
    recipientsList.forEach((recipient, idx) => {
        recipient.SigningOrder = idx + 1;
    });

    renderRecipientsList();
    updateSignatureDropdowns();
}

// Move recipient down in order
function moveRecipientDown(index) {
    if (index === recipientsList.length - 1) return;

    const temp = recipientsList[index];
    recipientsList[index] = recipientsList[index + 1];
    recipientsList[index + 1] = temp;

    // Update signing orders
    recipientsList.forEach((recipient, idx) => {
        recipient.SigningOrder = idx + 1;
    });

    renderRecipientsList();
    updateSignatureDropdowns();
}

// Render recipients list in UI
function renderRecipientsList() {
    const container = document.getElementById('recipientsList');
    if (!container) {
        console.error('RecipientsList container not found!');
        return;
    }

    container.innerHTML = '';

    // Update recipient count
    const countBadge = document.getElementById('recipientCount');
    if (countBadge) {
        const count = recipientsList.length;
        countBadge.textContent = `${count} recipient${count !== 1 ? 's' : ''}`;
    }

    if (recipientsList.length === 0) {
        container.innerHTML = `
            <div class="empty-recipients-state" style="text-align: center; padding: 40px 20px; border: 2px dashed #e5e7eb; border-radius: 8px; background: #fafbfc;">
                <i class="fas fa-users" style="font-size: 40px; color: #d1d5db; margin-bottom: 12px;"></i>
                <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 14px; font-weight: 500;">No recipients added yet</p>
                <p style="margin: 0; color: #9ca3af; font-size: 12px;">Click "Add Recipient" below to get started</p>
            </div>
        `;
        return;
    }

    recipientsList.forEach((recipient, index) => {
        const recipientItem = document.createElement('div');
        recipientItem.className = 'recipient-item';
        recipientItem.setAttribute('data-recipient-index', index);

        // Get initials for avatar
        const initials = recipient.Name.split(' ')
            .map(n => n[0])
            .join('')
            .toUpperCase()
            .substring(0, 2);

        // Conditionally render order badge based on signingOrderEnabled
        const orderBadgeHtml = signingOrderEnabled
            ? `<div class="recipient-order-badge">${recipient.SigningOrder}</div>`
            : '';

        // Conditionally show/hide move buttons based on signingOrderEnabled
        const moveButtonsStyle = signingOrderEnabled ? '' : 'display: none;';

        // ✅ NEW: Check if this is the first recipient (Primary)
        // ✅ NEW: Check if this is the primary recipient (by email, not by index)
        const isPrimaryRecipient = (recipient.Email === primaryRecipientEmail);
        const badgesHtml = isPrimaryRecipient ? `
            <div style="display: flex; gap: 4px; margin-top: 4px; flex-wrap: wrap;">
                <span style="padding: 2px 8px; background: #f3f4f6; border: 1px solid #d1d5db; border-radius: 10px; font-size: 11px; color: #6b7280; font-weight: 500;">Primary</span>
                <span style="padding: 2px 8px; background: #fef3c7; border: 1px solid #fde68a; border-radius: 10px; font-size: 11px; color: #92400e; font-weight: 500;">Signer</span>
            </div>
        ` : `
            <div style="display: flex; gap: 4px; margin-top: 4px; flex-wrap: wrap;">
                <span style="padding: 2px 8px; background: #fef3c7; border: 1px solid #fde68a; border-radius: 10px; font-size: 11px; color: #92400e; font-weight: 500;">Signer</span>
            </div>
        `;

        recipientItem.innerHTML = `
            ${orderBadgeHtml}
            <div class="recipient-avatar">${initials}</div>
            <div class="recipient-info">
                <p class="recipient-name">${recipient.Name}</p>
                <p class="recipient-email">${recipient.Email}</p>
                ${badgesHtml}
            </div>
            <div class="recipient-actions">
                <button class="recipient-action-btn btn-move-up" 
                        data-index="${index}" 
                        type="button"
                        style="${moveButtonsStyle}"
                        ${index === 0 ? 'disabled style="opacity: 0.3; cursor: not-allowed; ' + moveButtonsStyle + '"' : ''}
                        title="Move up">
                    <i class="fas fa-chevron-up" style="pointer-events: none;"></i>
                </button>
                <button class="recipient-action-btn btn-move-down" 
                        data-index="${index}" 
                        type="button"
                        style="${moveButtonsStyle}"
                        ${index === recipientsList.length - 1 ? 'disabled style="opacity: 0.3; cursor: not-allowed; ' + moveButtonsStyle + '"' : ''}
                        title="Move down">
                    <i class="fas fa-chevron-down" style="pointer-events: none;"></i>
                </button>
                <button class="recipient-action-btn btn-delete btn-remove-recipient" 
                        data-index="${index}"
                        type="button"
                        title="Remove recipient">
                    <i class="fas fa-trash-alt" style="pointer-events: none;"></i>
                </button>
            </div>
        `;

        container.appendChild(recipientItem);

        // DIRECT EVENT BINDING - Attach handlers directly to the buttons
        const moveUpBtn = recipientItem.querySelector('.btn-move-up');
        const moveDownBtn = recipientItem.querySelector('.btn-move-down');
        const removeBtn = recipientItem.querySelector('.btn-remove-recipient');

        // Only attach move handlers if signing order is enabled
        if (signingOrderEnabled) {
            if (moveUpBtn && !moveUpBtn.disabled) {
                moveUpBtn.addEventListener('click', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    console.log('⬆️ DIRECT: Move up clicked for index:', index);
                    moveRecipientUp(index);
                });
            }

            if (moveDownBtn && !moveDownBtn.disabled) {
                moveDownBtn.addEventListener('click', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    console.log('⬇ DIRECT: Move down clicked for index:', index);
                    moveRecipientDown(index);
                });
            }
        }

        if (removeBtn) {
            removeBtn.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                removeRecipient(index);
            });
        }
    });
}

// Add search functionality
document.getElementById('recipientSearch')?.addEventListener('input', function (e) {
    const searchTerm = e.target.value.toLowerCase().trim();
    const recipientItems = document.querySelectorAll('.recipient-item'); // Adjust selector as needed

    let visibleCount = 0;

    recipientItems.forEach(item => {
        const name = item.querySelector('.recipient-name')?.textContent.toLowerCase() || '';
        const email = item.querySelector('.recipient-email')?.textContent.toLowerCase() || '';

        if (name.includes(searchTerm) || email.includes(searchTerm)) {
            item.style.display = '';
            visibleCount++;
        } else {
            item.style.display = 'none';
        }
    });

    // Update recipient count
    document.getElementById('recipientCount').textContent =
        `${visibleCount} recipient${visibleCount !== 1 ? 's' : ''}`;
});

// Update all signature dropdowns with current recipients
function updateSignatureDropdowns() {
    console.log('🔄 Updating signature dropdowns with recipients:', recipientsList);

    // Build options HTML from recipientsList
    let options = '<option value="">-- Select Recipient --</option>';

    recipientsList.forEach(recipient => {
        options += `<option value="${recipient.Email}" data-name="${recipient.Name}">${recipient.Name}</option>`;
    });

    // Update the properties panel dropdown
    $('#signatureSigner').html(options);

    // Also update all signature elements on the canvas
    $('.doc-element[data-type="signature"]').each(function () {
        const $element = $(this);
        const currentSigner = $element.data('signer') || '';

        // If this signature element already has a signer assigned, update the label with recipient name
        if (currentSigner) {
            // Find the recipient by email
            const recipient = recipientsList.find(r => r.Email === currentSigner);

            if (recipient) {
                // Show actual recipient name
                $element.find('.signature-label').text(recipient.Name);
            } else {
                // Signer was removed, clear the assignment
                $element.data('signer', '');
                $element.find('.signature-label').text('Contact');
            }
        }
    });
}

// Save recipients to database
async function saveRecipients(templateId) {
    if (recipientsList.length === 0) {
        Swal.fire({
            text: "Please add at least one recipient.",
            icon: "warning",
            confirmButtonText: "Ok"
        });
        return false;
    }

    // ✅ NEW: Set IsPrimary flag for each recipient before saving
    const recipientsToSave = recipientsList.map(recipient => ({
        ...recipient,
        IsPrimary: (recipient.Email === primaryRecipientEmail)
    }));

    try {
        const response = await fetch('/api/template/recipients/save', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                TemplateId: templateId,
                Recipients: recipientsToSave
            })
        });

        const data = await response.json();

        if (data.StatusCode === 200) {
            console.log('✅ Recipients saved successfully');
            return true;
        } else {
            throw new Error(data.Message || 'Failed to save recipients');
        }
    } catch (error) {
        console.error('Error saving recipients:', error);
        Swal.fire({
            text: "Error saving recipients. Please try again.",
            icon: "error",
            confirmButtonText: "Ok"
        });
        return false;
    }
}

// Start signature workflow
async function startSignatureWorkflow(templateId) {
    try {
        const response = await fetch(`/api/template/${templateId}/start-workflow`, {
            method: 'POST'
        });

        const data = await response.json();

        if (data.StatusCode === 200) {
            Swal.fire({
                text: data.Message,
                icon: "success",
                confirmButtonText: "Ok"
            });
        } else {
            throw new Error(data.Message || 'Failed to start workflow');
        }
    } catch (error) {
        console.error('Error starting workflow:', error);
        Swal.fire({
            text: "Error starting signature workflow. Please try again.",
            icon: "error",
            confirmButtonText: "Ok"
        });
    }
}

// Add this at the beginning of your RecipientsModule
const openAddClientModal = () => {
    $('#addClientModal').fadeIn(200);
    // Clear form
    $('#clientFirstName').val('');
    $('#clientLastName').val('');
    $('#clientEmail').val('');
    $('#clientPhone').val('');
    $('#clientAddress').val('');
    $('#clientCity').val('');
    $('#clientState').val('United States');
    $('#clientZipCode').val('');
};

const closeAddClientModal = () => {
    $('#addClientModal').fadeOut(200);
};

const saveNewClient = async () => {
    const clientData = {
        FirstName: $('#clientFirstName').val().trim(),
        LastName: $('#clientLastName').val().trim(),
        Email: $('#clientEmail').val().trim(),
        PhoneNumber: $('#clientPhone').val().trim(),
        Address: $('#clientAddress').val().trim(),
        City: $('#clientCity').val().trim(),
        State: $('#clientState').val(),
        ZipCode: $('#clientZipCode').val().trim(),
        Country: 'United States'
    };

    // Validation
    if (!clientData.FirstName || !clientData.LastName || !clientData.Email) {
        if (typeof toastr !== 'undefined') {
            toastr.error('First Name, Last Name, and Email are required');
        } else {
            alert('First Name, Last Name, and Email are required');
        }
        return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(clientData.Email)) {
        if (typeof toastr !== 'undefined') {
            toastr.error('Please enter a valid email address');
        } else {
            alert('Please enter a valid email address');
        }
        return;
    }

    try {
        const response = await fetch('/api/template/client/add', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(clientData)
        });

        const result = await response.json();

        if (response.ok && result.StatusCode === 200) {
            if (typeof toastr !== 'undefined') {
                toastr.success('Client added successfully!');
            }

            closeAddClientModal();

            // Reload employees list to include the new client
            await loadEmployees();

            // Optionally, add the new client to the recipients list
            //if (result.Client) {
            //    addRecipient(result.Client.Email, result.Client.Name);
            //}
        } else {
            throw new Error(result.Message || 'Failed to add client');
        }
    } catch (error) {
        console.error('Error adding client:', error);
        if (typeof toastr !== 'undefined') {
            toastr.error(error.message || 'Failed to add client');
        } else {
            alert(error.message || 'Failed to add client');
        }
    }
};

// Add event listeners in your init function
$(document).ready(() => {
    // Add New Client button click
    $(document).on('click', '#btnAddNewClient', function (e) {
        e.preventDefault();
        openAddClientModal();
    });

    // Close modal
    $(document).on('click', '#closeAddClientModal, #cancelClientBtn', function (e) {
        e.preventDefault();
        closeAddClientModal();
    });

    // Save client
    $(document).on('click', '#saveClientBtn', async function (e) {
        e.preventDefault();
        await saveNewClient();
    });

    // Close modal on background click
    $(document).on('click', '#addClientModal', function (e) {
        if ($(e.target).is('#addClientModal')) {
            closeAddClientModal();
        }
    });
});

// Export for use in designer.js
window.RecipientsModule = {
    init: initRecipients,
    save: saveRecipients,
    startWorkflow: startSignatureWorkflow,
    getRecipients: () => recipientsList,
    getPrimaryEmail: () => primaryRecipientEmail  // ✅ NEW: Expose primary email
};

// Initialize when document is ready
$(document).ready(() => {
    initRecipients();
});