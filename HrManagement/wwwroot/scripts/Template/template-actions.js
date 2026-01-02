/**
 * Template Actions Module
 * Handles template-level actions like "Use Template", "Publish", etc.
 */

const TemplateActions = (() => {
    let templateId = null;
    let isTemplateEnabled = false; // Track if template is enabled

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

        // Show Recipients tab if template is already enabled (edit mode)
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

        // Publish button - Will handle workflow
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

            // ✅ UPDATED: Enable Publish button if template is enabled (regardless of recipients)
            if (isTemplateEnabled) {
                $btnPublish.prop('disabled', false)
                    .css('opacity', '1')
                    .attr('title', 'Publish template and start workflow');
            } else {
                $btnPublish.prop('disabled', true)
                    .css('opacity', '0.5')
                    .attr('title', 'Click "Use Template" first');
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

                // ✅ NEW: Reload template data to get fresh state
                await reloadTemplateData();

                // Show Recipients tab
                showRecipientsTab();

                // ✅ CRITICAL: Update button states to enable Publish
                updateButtonStates();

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
                                    <strong>Note:</strong> The Publish button is now enabled. You can publish the template anytime.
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
     * ✅ NEW: Reload template data to refresh the current state
     */
    const reloadTemplateData = async () => {
        try {
            console.log('🔄 Reloading template data...');

            const response = await fetch(`/api/template/load/${templateId}`);
            const result = await response.json();

            if (response.ok && result.StatusCode === 200) {
                const template = result.Template;

                // Update template name if changed
                if (template.Name) {
                    $('#templateName').val(template.Name);
                }

                // Update isTemplateEnabled flag
                if (template.IsTemplateEnabled !== undefined) {
                    isTemplateEnabled = template.IsTemplateEnabled;
                }

                // Trigger custom event for other modules
                $(document).trigger('templateDataRefreshed', [template]);

                console.log('✅ Template data refreshed successfully');
                return template;
            } else {
                throw new Error(result.Message || 'Failed to reload template');
            }
        } catch (error) {
            console.error('❌ Error reloading template data:', error);
            // Don't show error to user - fail silently
            return null;
        }
    };

    /**
    * Handle "Publish" button click - Start the workflow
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

        // ✅ UPDATED: Check if template is enabled
        if (!isTemplateEnabled) {
            await Swal.fire({
                title: 'Template Not Enabled',
                text: 'Please click "Use Template" button first.',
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
                confirmButtonText: 'Ok'
            });
            return;
        }

        // Confirm publish
        const result = await Swal.fire({
            title: 'Publish Template?',
            html: `
            <div style="text-align: left; padding: 10px;">
                <p style="margin-bottom: 12px; color: #6b7280;">
                    This will start the signature workflow and send an email to the first recipient.
                </p>
                <div style="background: #f0f9ff; padding: 12px; border-radius: 6px; border-left: 3px solid #3b82f6;">
                    <strong style="color: #1e40af;">Recipients:</strong>
                    <div style="margin-top: 8px;">
                        ${recipients.map((r, i) => `
                            <div style="padding: 4px 0; color: #374151;">
                                ${i + 1}. ${r.Name} (${r.Email})
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        `,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Yes, Publish',
            cancelButtonText: 'Cancel',
            customClass: {
                confirmButton: 'btn btn-primary',
                cancelButton: 'btn btn-secondary'
            }
        });

        if (!result.isConfirmed) {
            return;
        }

        // Start workflow
        try {
            const response = await fetch(`/api/template/${templateId}/start-workflow`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            const data = await response.json();

            if (data.StatusCode === 200) {
                await Swal.fire({
                    title: 'Published!',
                    html: `
                    <div style="text-align: left; padding: 10px;">
                        <p style="margin-bottom: 12px; color: #6b7280;">
                            ${data.Message}
                        </p>
                        <div style="background: #f0fdf4; padding: 12px; border-radius: 6px; border-left: 3px solid #10b981;">
                            <strong style="color: #065f46;">Next Step:</strong>
                            <p style="margin: 8px 0 0 0; color: #374151; font-size: 14px;">
                                An email has been sent to <strong>${data.CurrentRecipient.Name}</strong> to begin signing.
                            </p>
                        </div>
                    </div>
                `,
                    icon: 'success',
                    confirmButtonText: 'View Templates',
                    customClass: {
                        confirmButton: 'btn btn-primary'
                    }
                }).then(() => {
                    window.location.href = '/Template/Index';
                });
            } else {
                throw new Error(data.Message || 'Failed to publish template');
            }
        } catch (error) {
            console.error('Error publishing template:', error);
            await Swal.fire({
                title: 'Error',
                text: 'Failed to publish template. Please try again.',
                icon: 'error',
                confirmButtonText: 'Ok'
            });
        }
    };

    /**
     * Show Recipients Tab Button (make it visible)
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
        isEnabled: () => isTemplateEnabled,
        reloadTemplateData // ✅ NEW: Expose reload function
    };
})();

// Export to global scope
window.TemplateActions = TemplateActions;