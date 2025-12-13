/**
 * Template Actions Module
 * Handles template-level actions like "Use Template", "Publish", etc.
 */

const TemplateActions = (() => {
    let templateId = null;
    let isTemplateEnabled = false; // ✅ NEW: Track if template is enabled

    /**
     * Initialize the module
     * @param {number} id - Current template ID
     * @param {boolean} enabled - IsTemplateEnabled flag from database
     */
    const init = (id, enabled = false) => {
        templateId = id;
        isTemplateEnabled = enabled;
        initEventListeners();
        updateButtonStates();

        // ✅ NEW: Show Recipients tab if template is already enabled (edit mode)
        if (isTemplateEnabled && templateId) {
            showRecipientsTabButton();
        }
    };

    /**
     * Initialize all event listeners
     */
    const initEventListeners = () => {
        // Use Template button - Shows Recipients tab and saves flag
        $('#btnUseTemplate').off('click').on('click', handleUseTemplate);

        // Publish button - Will handle workflow (to be implemented later)
        $('#btnPublish').off('click').on('click', handlePublish);

        // Update button states when template is saved
        $(document).on('templateSaved', function (e, savedTemplateId) {
            templateId = savedTemplateId;
            updateButtonStates();
        });
    };

    /**
     * Update button states based on template state
     */
    const updateButtonStates = () => {
        const $btnUse = $('#btnUseTemplate');
        const $btnPublish = $('#btnPublish');

        if (!templateId) {
            // Template not saved - disable both buttons
            $btnUse.prop('disabled', true)
                .css('opacity', '0.5')
                .attr('title', 'Save template first');

            $btnPublish.prop('disabled', true)
                .css('opacity', '0.5')
                .attr('title', 'Save template first');
        } else {
            // Template saved - enable Use Template button
            $btnUse.prop('disabled', false)
                .css('opacity', '1')
                .attr('title', 'Configure recipients for this template');

            // Publish button - check if recipients exist
            const recipients = window.RecipientsModule.getRecipients();
            if (recipients && recipients.length > 0) {
                $btnPublish.prop('disabled', false)
                    .css('opacity', '1')
                    .attr('title', 'Publish template and start workflow');
            } else {
                $btnPublish.prop('disabled', true)
                    .css('opacity', '0.5')
                    .attr('title', 'Add recipients first using "Use Template"');
            }
        }
    };

    /**
     * Handle "Use Template" button click
     * Saves IsTemplateEnabled flag and shows Recipients tab
     */
    const handleUseTemplate = async () => {
        if (!templateId) {
            await Swal.fire({
                title: 'Template Not Saved',
                text: 'Please save the template first.',
                icon: 'warning',
                confirmButtonText: 'Ok'
            });
            return;
        }

        // ✅ NEW: Save IsTemplateEnabled flag to database
        try {
            const response = await fetch(`/api/template/${templateId}/enable`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            const data = await response.json();

            if (data.StatusCode === 200) {
                isTemplateEnabled = true;
                $("#btnUseTemplate").removeAttr("disabled");

                // Show Recipients tab
                showRecipientsTab();

                // Show success message
                await Swal.fire({
                    title: 'Template Enabled',
                    html: `
                        <div style="text-align: left; padding: 10px;">
                            <p style="margin-bottom: 12px; color: #6b7280;">
                                The <strong>Recipients</strong> tab is now available.
                            </p>
                            <p style="margin-bottom: 12px; color: #6b7280;">
                                Please add recipients who will need to sign this template.
                            </p>
                            <div style="background: #f0f9ff; padding: 12px; border-radius: 6px; border-left: 3px solid #3b82f6; margin-top: 12px;">
                                <p style="margin: 0; font-size: 13px; color: #1e40af;">
                                    <i class="fas fa-info-circle" style="margin-right: 6px;"></i>
                                    <strong>Note:</strong> Recipients tab will remain visible when you edit this template.
                                </p>
                            </div>
                        </div>
                    `,
                    icon: 'success',
                    confirmButtonText: 'Add Recipients',
                    customClass: {
                        confirmButton: 'btn btn-primary'
                    }
                });
            } else {
                throw new Error(data.Message || 'Failed to enable template');
            }
        } catch (error) {
            console.error('Error enabling template:', error);
            await Swal.fire({
                title: 'Error',
                text: 'Failed to enable template. Please try again.',
                icon: 'error',
                confirmButtonText: 'Ok'
            });
        }
    };

    /**
     * Handle "Publish" button click
     * This will start the workflow (to be implemented later)
     */
    const handlePublish = async () => {
        if (!templateId) {
            await Swal.fire({
                title: 'Template Not Saved',
                text: 'Please save the template first.',
                icon: 'warning',
                confirmButtonText: 'Ok'
            });
            return;
        }

        const recipients = window.RecipientsModule.getRecipients();

        if (!recipients || recipients.length === 0) {
            await Swal.fire({
                title: 'No Recipients',
                text: 'Please add recipients first using "Use Template" button.',
                icon: 'warning',
                confirmButtonText: 'Ok',
                showCancelButton: true,
                cancelButtonText: 'Add Recipients',
                customClass: {
                    confirmButton: 'btn btn-primary',
                    cancelButton: 'btn btn-secondary'
                }
            }).then((result) => {
                if (!result.isConfirmed) {
                    // User clicked "Add Recipients"
                    handleUseTemplate();
                }
            });
            return;
        }

        // ✅ TODO: Implement workflow start logic here
        // For now, just show a placeholder message
        await Swal.fire({
            title: 'Coming Soon',
            html: `
                <div style="text-align: left;">
                    <p style="margin-bottom: 10px;">Publish and workflow functionality will be implemented here.</p>
                    <div style="background: #fef3c7; padding: 12px; border-radius: 6px; border-left: 3px solid #f59e0b; margin-top: 10px;">
                        <strong style="color: #92400e;">Recipients Ready:</strong>
                        <div style="margin-top: 6px;">
                            ${recipients.map((r, i) => `
                                <div style="padding: 4px 0; color: #78350f;">
                                    ${i + 1}. ${r.Name} (${r.Email})
                                </div>
                            `).join('')}
                        </div>
                    </div>
                    <p style="margin-top: 12px; font-size: 13px; color: #6b7280;">
                        This will start the signature workflow and send emails to recipients.
                    </p>
                </div>
            `,
            icon: 'info',
            confirmButtonText: 'Ok'
        });
    };

    /**
     * ✅ NEW: Show Recipients Tab Button (make it visible)
     */
    const showRecipientsTabButton = () => {
        const $recipientsTabBtn = $('[data-tab="recipients"]');
        $recipientsTabBtn.show();
    };

    /**
     * Show Recipients Tab
     */
    const showRecipientsTab = () => {
        const $recipientsTabBtn = $('[data-tab="recipients"]');

        // Show the tab button if hidden
        showRecipientsTabButton();

        // Automatically switch to Recipients tab
        setTimeout(() => {
            $recipientsTabBtn.click();
            $('#leftSidebar').removeClass('hidden');
        }, 300);

        // Update button states
        updateButtonStates();
    };

    // Public API
    return {
        init,
        updateButtonStates,
        isEnabled: () => isTemplateEnabled // ✅ NEW: Expose enabled state
    };
})();

// Export to global scope
window.TemplateActions = TemplateActions;