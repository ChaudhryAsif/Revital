// ✅ Enhanced Signature Modal Implementation
let currentSignaturePad = null;
let currentSignatureElement = null;
let currentSignatureTab = 'draw';
let currentSignatureColor = '#000000';
let currentSignatureFont = "'Aguafina Script', cursive";

// Initialize signature modal
function openSignatureModal(signatureElement) {
    console.log('🔍 openSignatureModal called with:', signatureElement);

    // ✅ CRITICAL FIX: Ensure we have a valid element
    if (!signatureElement) {
        console.error('❌ No signature element provided');
        return;
    }

    // ✅ Handle both jQuery objects and DOM elements
    if (signatureElement instanceof jQuery) {
        currentSignatureElement = signatureElement[0]; // Convert to DOM element
    } else if (signatureElement instanceof HTMLElement) {
        currentSignatureElement = signatureElement;
    } else {
        console.error('❌ Invalid signature element type:', typeof signatureElement);
        return;
    }

    // ✅ Verify we have a valid element stored
    if (!currentSignatureElement) {
        console.error('❌ Failed to store signature element');
        return;
    }

    console.log('✅ Stored signature element:', currentSignatureElement);

    const modal = document.getElementById('signatureModal');

    if (!modal) {
        console.error('❌ Signature modal not found in DOM');
        return;
    }

    // ✅ CRITICAL FIX: Set display properties properly
    modal.style.display = 'flex';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100%';
    modal.style.height = '100%';
    modal.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    modal.style.zIndex = '9999';

    console.log('✅ Signature modal display set:', modal.style.display);
    console.log('✅ Modal element:', modal);

    // Reset to draw tab
    switchSignatureTab('draw');

    // Initialize canvas for draw tab
    initializeSignatureCanvas();

    console.log('✅ Signature modal opened for element:', currentSignatureElement);

    // Check for existing signature
    const existingSignature = $(currentSignatureElement).data('signature-data');
    const existingType = $(currentSignatureElement).data('signature-type');

    if (existingSignature && existingType === 'draw') {
        currentSignaturePad.fromDataURL(existingSignature);
    } else if (existingSignature && existingType === 'type') {
        const typeData = $(currentSignatureElement).data('signature-text-data');
        if (typeData) {
            switchSignatureTab('type');
            $('#signatureTypeInput').val(typeData.text);
            $('#signatureFontFamily').val(typeData.font);
            currentSignatureColor = typeData.color;
            updateColorButtons(typeData.color);
            updateTypedSignaturePreview();
        }
    }
}

// Initialize signature canvas
function initializeSignatureCanvas() {
    const canvas = document.getElementById('signatureCanvas');
    if (!canvas) {
        console.error('❌ Signature canvas not found');
        return;
    }

    currentSignaturePad = new SignaturePad(canvas, {
        backgroundColor: 'rgb(255, 255, 255)',
        penColor: 'rgb(0, 0, 0)',
        minWidth: 1,
        maxWidth: 2.5,
        throttle: 0,
        minDistance: 1
    });

    console.log('✅ Signature pad initialized');
}

// Switch between Draw and Type tabs
function switchSignatureTab(tabName) {
    currentSignatureTab = tabName;

    // Update tab buttons
    $('.signature-tab-btn').removeClass('active').css({
        'color': '#6b7280',
        'border-bottom-color': 'transparent'
    });
    $(`.signature-tab-btn[data-tab="${tabName}"]`).addClass('active').css({
        'color': '#3b82f6',
        'border-bottom-color': '#3b82f6'
    });

    // Update tab content
    $('.signature-tab-content').hide();
    if (tabName === 'draw') {
        $('#signatureDrawTab').show();
        if (currentSignaturePad) {
            setTimeout(() => currentSignaturePad.clear(), 100);
        }
    } else {
        $('#signatureTypeTab').show();
        $('#signatureTypeInput').focus();
    }
}

// Tab click handlers
$(document).on('click', '.signature-tab-btn', function () {
    const tabName = $(this).data('tab');
    switchSignatureTab(tabName);
});

// Font family change
$(document).on('change', '#signatureFontFamily', function () {
    currentSignatureFont = $(this).val();
    updateTypedSignaturePreview();
});

// Color button click
$(document).on('click', '.signature-color-btn', function () {
    currentSignatureColor = $(this).data('color');
    updateColorButtons(currentSignatureColor);
    updateTypedSignaturePreview();
});

// Update color button states
function updateColorButtons(selectedColor) {
    $('.signature-color-btn').removeClass('active').css('box-shadow', '0 0 0 2px transparent');
    $(`.signature-color-btn[data-color="${selectedColor}"]`).addClass('active').css('box-shadow', '0 0 0 2px #3b82f6');
}

// Typed signature input
$(document).on('input', '#signatureTypeInput', function () {
    updateTypedSignaturePreview();
});

// Update typed signature preview
function updateTypedSignaturePreview() {
    const input = $('#signatureTypeInput');
    input.css({
        'font-family': currentSignatureFont,
        'color': currentSignatureColor
    });
}

// ✅ Accept and sign button - Main handler
$(document).on('click', '#btnAcceptSignature', function () {
    console.log('🖊️ Accept and sign clicked, tab:', currentSignatureTab);

    // ✅ CRITICAL FIX: Verify we have a valid element
    if (!currentSignatureElement) {
        console.error('❌ No signature element stored');
        Swal.fire({
            text: "An error occurred. Please try clicking the signature field again.",
            icon: "error",
            confirmButtonText: "Ok"
        });
        return;
    }

    if (currentSignatureTab === 'draw') {
        saveDrawnSignature();
    } else {
        saveTypedSignature();
    }
});

// ✅ Save drawn signature
function saveDrawnSignature() {
    if (!currentSignaturePad || currentSignaturePad.isEmpty()) {
        Swal.fire({
            text: "Please draw your signature first.",
            icon: "warning",
            confirmButtonText: "Ok"
        });
        return;
    }

    const signatureData = currentSignaturePad.toDataURL('image/png');
    console.log('✅ Signature drawn, data length:', signatureData.length);

    // Store signature data in element
    $(currentSignatureElement).data('signature-data', signatureData);
    $(currentSignatureElement).data('signature-type', 'draw');

    // ✅ Call the completion callback
    updateSignatureDisplay(signatureData);

    showSuccessAndClose();
}

// ✅ Save typed signature
function saveTypedSignature() {
    const signatureText = $('#signatureTypeInput').val().trim();

    if (!signatureText) {
        Swal.fire({
            text: "Please type your signature first.",
            icon: "warning",
            confirmButtonText: "Ok"
        });
        return;
    }

    console.log('✅ Signature typed:', signatureText);

    // Create canvas to convert text to image
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 150;
    const ctx = canvas.getContext('2d');

    // Set font and color
    ctx.font = `60px ${currentSignatureFont}`;
    ctx.fillStyle = currentSignatureColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(signatureText, canvas.width / 2, canvas.height / 2);

    const signatureImage = canvas.toDataURL('image/png');

    // Store signature data
    $(currentSignatureElement).data('signature-data', signatureImage);
    $(currentSignatureElement).data('signature-type', 'type');
    $(currentSignatureElement).data('signature-text-data', {
        text: signatureText,
        font: currentSignatureFont,
        color: currentSignatureColor
    });

    // ✅ Call the completion callback
    updateSignatureDisplay(signatureImage);

    showSuccessAndClose();
}

// ✅ Update signature display - CALL PARENT PAGE CALLBACK
function updateSignatureDisplay(signatureImageData) {
    // ✅ CRITICAL FIX: Verify we have a valid element before proceeding
    if (!currentSignatureElement) {
        console.error('❌ Cannot update display: currentSignatureElement is null');
        return;
    }

    const $element = $(currentSignatureElement);

    // ✅ CRITICAL FIX: Verify jQuery wrapper is valid
    if (!$element || $element.length === 0) {
        console.error('❌ Cannot create jQuery object from currentSignatureElement');
        return;
    }

    const type = $element.attr('data-type') || 'signature';

    console.log('📝 Updating signature display...', {
        element: currentSignatureElement,
        elementId: $element.attr('id'),
        hasImage: !!signatureImageData,
        dataLength: signatureImageData ? signatureImageData.length : 0,
        type: type,
        hasCallback: typeof window.onSignatureComplete === 'function'
    });

    // ✅ CRITICAL: Call the onSignatureComplete callback from SignDocument.cshtml
    if (typeof window.onSignatureComplete === 'function') {
        console.log('✅ Calling window.onSignatureComplete callback');
        window.onSignatureComplete($element, signatureImageData, type);
    } else {
        console.warn('⚠️ window.onSignatureComplete callback not found, updating display manually');

        // Fallback: Update display manually (for Designer view)
        const signerName = $element.data('signer') || $element.attr('data-signer') || 'Contact';

        // Clear and rebuild element content
        $element.html(`
            <div class="signature-signer-name" style="font-size: 12px; font-weight: 600; color: #374151; margin-bottom: 8px; padding: 0;">
                ${signerName}
            </div>
            <div class="signature-display" style="text-align: center; padding: 10px;">
                <img src="${signatureImageData}" 
                     style="max-width: 100%; max-height: 100px; height: auto; display: inline-block; border-radius: 4px;" 
                     alt="Signature">
            </div>
        `);

        // Apply signed styling
        $element.addClass('is-signed').css({
            'border': '2px solid #10b981',
            'background': 'white',
            'padding': '12px',
            'border-radius': '6px',
            'min-height': 'auto'
        });

        // Store signature data
        $element.data('signature-data', signatureImageData);
        $element.data('signer-name', signerName);
    }

    console.log('✅ Signature display updated successfully');
}

// ✅ Show success message and close modal
function showSuccessAndClose() {
    Swal.fire({
        text: "Signature saved successfully!",
        icon: "success",
        timer: 1500,
        showConfirmButton: false
    });

    closeSignatureModal();
}

// Cancel/Close signature modal
$(document).on('click', '#btnCancelSignature, #closeSignatureModal', function () {
    closeSignatureModal();
});

// Close modal helper
function closeSignatureModal() {
    const modal = document.getElementById('signatureModal');
    if (modal) {
        modal.style.display = 'none';
    }

    // Reset state
    if (currentSignaturePad) {
        currentSignaturePad.clear();
    }
    currentSignaturePad = null;
    currentSignatureElement = null;
    $('#signatureTypeInput').val('');

    console.log('✅ Signature modal closed');
}

// ✅ Click handler for both Designer AND SignDocument views
$(document).on('click', '.doc-element[data-type="signature"]:not(.is-signed)', function (e) {
    // Don't open if clicking toolbar buttons
    if ($(e.target).closest('.element-toolbar').length) {
        return;
    }

    console.log('🖊️ Signature field clicked, opening modal...');
    console.log('🔍 Click handler this:', this);
    openSignatureModal(this);
});

// ✅ Keep double-click handler as fallback
$(document).on('dblclick', '.doc-element[data-type="signature"]:not(.is-signed)', function () {
    console.log('🖊️ Opening signature modal (double-click)...');
    openSignatureModal(this);
});

// ✅ Export function for external use
window.SignatureModule = {
    openModal: openSignatureModal,
    closeModal: closeSignatureModal,
    getCurrentElement: () => currentSignatureElement
};

console.log('✅ Signature module loaded successfully');