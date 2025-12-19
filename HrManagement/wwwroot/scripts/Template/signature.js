// ✅ Enhanced Signature Modal Implementation
let currentSignaturePad = null;
let currentSignatureElement = null;
let currentSignatureTab = 'draw';
let currentSignatureColor = '#000000';
let currentSignatureFont = "'Aguafina Script', cursive";

// Initialize signature modal
// Around line 755 - Replace openSignatureModal
function openSignatureModal($element, type) {
    console.log('🖊️ Opening signature modal...', { type, element: $element });

    // Store reference for completion callback
    window.currentSigningElement = $element;
    window.currentSigningType = type;

    // Call the signature.js module (expects DOM element, not jQuery)
    if (window.SignatureModule && window.SignatureModule.openModal) {
        window.SignatureModule.openModal($element[0]);
    } else {
        console.error('❌ SignatureModule not loaded');
        Swal.fire('Error', 'Signature module not loaded. Please refresh the page.', 'error');
    }
}

// Around line 849 - Replace onSignatureComplete
function onSignatureComplete($element, signatureDataUrl, type) {
    console.log('✅ onSignatureComplete called', { element: $element, type });

    // Make sure $element is a jQuery object
    if (!($element instanceof jQuery)) {
        $element = $($element);
    }

    const elementId = $element.attr('id');
    const signerName = $element.attr('data-signer') || currentRecipientEmail;

    console.log('📝 Signature data:', { elementId, signerName, type });

    // Update UI immediately
    $element.addClass('is-signed').css({
        'border': '2px solid #10b981',
        'background': 'white',
        'padding': '12px'
    });

    // Clear and rebuild element content
    $element.html(`
        <div class="signature-signer-name" style="font-size: 12px; font-weight: 600; color: #374151; margin-bottom: 8px;">
            ${signerName}
        </div>
        <div class="signature-display" style="text-align: center; padding: 10px;">
            <img src="${signatureDataUrl}" 
                 style="max-width: 100%; max-height: 100px; height: auto; display: inline-block;" 
                 alt="Signature">
        </div>
    `);

    filledFields++;
    updateProgress();

    console.log('✓ Signature completed for element:', elementId);
}

// Initialize signature canvas
function initializeSignatureCanvas() {
    const canvas = document.getElementById('signatureCanvas');
    if (!canvas) return;

    currentSignaturePad = new SignaturePad(canvas, {
        backgroundColor: 'rgb(255, 255, 255)',
        penColor: 'rgb(0, 0, 0)',
        minWidth: 1,
        maxWidth: 2.5,
        throttle: 0,
        minDistance: 1
    });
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

    // Store signature data in element
    $(currentSignatureElement).data('signature-data', signatureData);
    $(currentSignatureElement).data('signature-type', 'draw');

    // Update visual display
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

    // Update visual display
    updateSignatureDisplay(signatureImage);

    showSuccessAndClose();
}

// ✅ Update signature display in the document
// Replace the updateSignatureDisplay function (around line 164)
function updateSignatureDisplay(signatureImageData) {
    const $element = $(currentSignatureElement);

    console.log('📝 Updating signature display...', {
        element: $element,
        hasImage: !!signatureImageData
    });

    // Get signer information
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

    // ✅ NEW: Call the completion callback if it exists (for SignDocument.cshtml)
    if (typeof onSignatureComplete === 'function') {
        const type = $element.attr('data-type') || 'signature';
        onSignatureComplete($element, signatureImageData, type);
    }

    console.log('✅ Signature display updated, signer:', signerName);
}

// ✅ Add this new function to update signer information
function updateSignerInformation() {
    if (!currentSignatureElement) return;

    const signerName = $('#signatureSigner option:selected').text();
    $(currentSignatureElement).data('signer-name', signerName);

    console.log('📝 Signer updated to:', signerName);
}

// ✅ Add event listener for signer dropdown change
$(document).on('change', '#signatureSigner', function () {
    updateSignerInformation();
});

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
    modal.style.display = 'none';

    // Reset state
    currentSignaturePad = null;
    currentSignatureElement = null;
    $('#signatureTypeInput').val('');

    console.log('✅ Signature modal closed');
}

// ✅ Double-click on signature element to open modal
$(document).on('dblclick', '.doc-element[data-type="signature"]', function () {
    console.log('🖊️ Opening signature modal...');
    openSignatureModal(this);
});

// ✅ Click handler for signature elements (alternative to double-click)
$(document).on('click', '.doc-element[data-type="signature"]:not(.is-signed)', function (e) {
    // Only open if not already signed and not clicking toolbar buttons
    if (!$(e.target).closest('.element-toolbar').length) {
        console.log('🖊️ Signature field clicked, opening modal...');
        openSignatureModal(this);
    }
});

// ✅ Export function for external use
window.SignatureModule = {
    openModal: openSignatureModal,
    closeModal: closeSignatureModal,
    getCurrentElement: () => currentSignatureElement
};

console.log('✅ Signature module loaded successfully');