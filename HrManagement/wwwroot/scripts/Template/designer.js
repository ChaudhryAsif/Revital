"use strict";

const TemplateDesigner = (() => {
    let selectedElement = null;
    let elementCounter = 0;

    // Initialize
    const init = () => {
        initEventListeners();
        initDragAndDrop();
    };

    // Event Listeners
    const initEventListeners = () => {
        // Toolbar buttons
        $('#btnAddElement').on('click', () => toggleSidebar('left'));
        $('#closeSidebar').on('click', () => $('#leftSidebar').addClass('hidden'));
        $('#closeProperties').on('click', () => $('#rightPanel').addClass('hidden'));

        // Text formatting commands
        // Text formatting commands
        $('.text-formatting-toolbar').on('click', '[data-command]', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const command = $(this).data('command');

            // ✅ FIX: Handle alignment commands differently
            if (['justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull'].includes(command)) {
                handleAlignment(command);
                // Update active state for alignment buttons
                $('.text-formatting-toolbar [data-command^="justify"]').removeClass('active');
                $(this).addClass('active');
            } else if (['bold', 'italic', 'underline', 'strikeThrough'].includes(command)) {
                // Handle text formatting commands
                handleTextFormatting(command);
                $(this).toggleClass('active');
            } else {
                document.execCommand(command, false, null);
                $(this).toggleClass('active');
            }
        });

        // Font controls
        $('#fontFamily').on('change', function () {
            const selectedFont = $(this).val();

            // Get current selection
            const selection = window.getSelection();
            if (selection.rangeCount > 0 && selectedElement) {
                const $element = $(selectedElement);
                const $editableElement = $(selection.anchorNode).closest('[contenteditable="true"]');

                if ($editableElement.length && $element.find($editableElement).length) {
                    // Apply font to the current contenteditable element
                    $editableElement.css('font-family', selectedFont);
                } else {
                    // Apply to all contenteditable elements in the selected element
                    $element.find('[contenteditable="true"]').css('font-family', selectedFont);
                }
            }
        });

        $('#fontSize').on('change', function () {
            document.execCommand('fontSize', false, '7');
            const selection = window.getSelection();
            if (selection.rangeCount > 0) {
                const span = selection.anchorNode.parentElement;
                span.style.fontSize = $(this).val();
            }
        });

        // Detect current text style when clicking on contenteditable elements
        $(document).on('click focus keyup', '[contenteditable="true"]', function (e) {
            e.stopPropagation();

            // Make sure the parent element is selected
            const $docElement = $(this).closest('.doc-element');
            if ($docElement.length) {
                // Select the parent element if not already selected
                if (!$docElement.hasClass('selected')) {
                    selectElement($docElement[0]);
                } else {
                    // Just update the toolbar if already selected
                    updateTextStyleDropdown(this);
                }
            }
        });

        // Also update when selecting text
        $(document).on('mouseup', '[contenteditable="true"]', function () {
            updateTextStyleDropdown(this);
        });

        // Add page button
        $('#addPageBtn').on('click', addNewPage);

        // Save button
        $('#btnSave').on('click', saveTemplate);

        // Publish button
        $('#btnPublish').on('click', publishTemplate);

        // Property inputs
        $('#bgColor').on('change', updateElementProperty);
        $('#marginTop, #marginRight, #marginBottom, #marginLeft').on('input', updateElementMargin);
        $('#paddingTop, #paddingRight, #paddingBottom, #paddingLeft').on('input', updateElementPadding);

        // Use event delegation for element actions
        $(document).on('click', '.doc-element', function (e) {
            // Only select if clicking the element itself, not toolbar buttons
            if (!$(e.target).closest('.element-toolbar-btn').length) {
                e.stopPropagation();
                selectElement(this);
            }
        });

        // Event delegation for delete button
        $(document).on('click', '[data-action="delete"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            $element.remove();
            $('#rightPanel').addClass('hidden');
            $('#textFormattingToolbar').removeClass('show');
            selectedElement = null;
        });

        // Event delegation for duplicate button
        $(document).on('click', '[data-action="duplicate"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            const clone = $element.clone();
            clone.attr('id', `element-${++elementCounter}`);
            clone.removeClass('selected');
            $element.after(clone);
        });

        // Event delegation for image upload
        $(document).on('click', '.doc-element[data-type="image"] .element-content', function (e) {
            if (!$(e.target).is('img')) {
                $(this).find('.image-upload').click();
            }
        });

        $(document).on('change', '.image-upload', function (e) {
            const file = e.target.files[0];
            if (file) {
                const $element = $(this).closest('.doc-element');
                const reader = new FileReader();
                reader.onload = function (event) {
                    $element.find('.element-content').html(`
                        <img src="${event.target.result}" style="max-width: 100%; height: auto; border-radius: 6px;">
                        <input type="file" accept="image/*" style="display: none;" class="image-upload">
                    `);
                };
                reader.readAsDataURL(file);
            }
        });
    };

    // alignment only for selected text
    const handleAlignment = (command) => {
        if (!selectedElement) return;

        const selection = window.getSelection();

        // If there's a text selection, only apply to that selection
        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            // User has selected some text
            const range = selection.getRangeAt(0);

            // Create a span to wrap the selected text
            const alignmentMap = {
                'justifyLeft': 'left',
                'justifyCenter': 'center',
                'justifyRight': 'right',
                'justifyFull': 'justify'
            };

            const textAlign = alignmentMap[command];

            // Extract the selected content
            const selectedContent = range.extractContents();

            // Create a span with the alignment style
            const span = document.createElement('span');
            span.style.display = 'inline-block';
            span.style.textAlign = textAlign;
            span.style.width = '100%';
            span.appendChild(selectedContent);

            // Insert the span at the selection
            range.insertNode(span);

            // Select the newly created span
            selection.removeAllRanges();
            const newRange = document.createRange();
            newRange.selectNodeContents(span);
            selection.addRange(newRange);
        } else {
            // No selection - apply to the currently focused contenteditable element
            const $element = $(selectedElement);
            const focusedElement = document.activeElement;

            if (focusedElement && $(focusedElement).attr('contenteditable') === 'true') {
                const alignmentMap = {
                    'justifyLeft': 'left',
                    'justifyCenter': 'center',
                    'justifyRight': 'right',
                    'justifyFull': 'justify'
                };

                const textAlign = alignmentMap[command];
                $(focusedElement).css('text-align', textAlign);
            } else {
                // Fallback: apply to the first contenteditable element
                const $content = $element.find('.element-content');
                const firstEditable = $content.find('[contenteditable="true"]').first();

                if (firstEditable.length) {
                    const alignmentMap = {
                        'justifyLeft': 'left',
                        'justifyCenter': 'center',
                        'justifyRight': 'right',
                        'justifyFull': 'justify'
                    };

                    const textAlign = alignmentMap[command];
                    firstEditable.css('text-align', textAlign);
                }
            }
        }
    };

    // Toggle Sidebar
    const toggleSidebar = (side) => {
        if (side === 'left') {
            $('#leftSidebar').toggleClass('hidden');
            $('#rightPanel').addClass('hidden');
        }
    };

    // Drag and Drop
    const initDragAndDrop = () => {
        const elementItems = document.querySelectorAll('.element-item');
        const pageContainer = document.querySelector('.page-container');

        // Make elements draggable
        elementItems.forEach(item => {
            item.addEventListener('dragstart', handleDragStart);
            item.addEventListener('dragend', handleDragEnd);
        });

        // Make page container droppable
        pageContainer.addEventListener('dragover', handleDragOver);
        pageContainer.addEventListener('drop', handleDrop);
    };

    let draggedType = null;

    const handleDragStart = (e) => {
        draggedType = e.target.closest('.element-item').getAttribute('data-type');
        e.dataTransfer.effectAllowed = 'copy';
        e.target.style.opacity = '0.5';
    };

    const handleDragEnd = (e) => {
        e.target.style.opacity = '1';
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    };

    const handleDrop = (e) => {
        e.preventDefault();

        if (!draggedType) return;

        const pageContainer = e.currentTarget;
        createElement(draggedType, pageContainer);

        draggedType = null;

        // Show properties panel
        $('#rightPanel').removeClass('hidden');
    };

    // Create Element
    const createElement = (type, container) => {
        elementCounter++;
        const elementId = `element-${elementCounter}`;

        let elementHTML = '';

        switch (type) {
            case 'text':
                    elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="text">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="duplicate" title="Duplicate">
                                <i class="far fa-copy"></i>
                            </button>
                            <button class="element-toolbar-btn" data-action="move" title="Move">
                                <i class="fas fa-arrows-alt"></i>
                            </button>
                            <button class="element-toolbar-btn" data-action="delete" title="Delete">
                                <i class="far fa-trash-alt"></i>
                            </button>
                        </div>
                        <div class="element-drag-handle">
                            <i class="fas fa-grip-vertical"></i>
                        </div>
                        <div class="element-content" style="padding: 15px; border: 2px solid #e5e7eb; border-radius: 6px; background: #f9fafb;">
                            <h2 contenteditable="true" style="font-family: 'Open Sans'; font-size: 32px; font-weight: 600; margin-bottom: 10px; color: #111827;">Heading</h2>
                            <p contenteditable="true" style="font-family: 'Open Sans'; color: #6b7280; font-size: 14px;">Add text to your document.</p>
                        </div>
                    </div>
                `;
                break;

            case 'image':
                elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="image">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                            <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
                        </div>
                        <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
                        <div class="element-content" style="padding: 40px; border: 2px dashed #d1d5db; border-radius: 6px; text-align: center; background: #f9fafb;">
                            <i class="far fa-image" style="font-size: 48px; color: #9ca3af; margin-bottom: 10px;"></i>
                            <p style="color: #6b7280; font-size: 14px;">Click to upload image</p>
                            <input type="file" accept="image/*" style="display: none;" class="image-upload">
                        </div>
                    </div>
                `;
                break;

            case 'signature':
                elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="signature">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                            <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
                        </div>
                        <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
                        <div class="element-content">
                            <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">Contact</label>
                            <div style="padding: 40px; border: 2px dashed #ef4444; border-radius: 6px; text-align: center; background: #fef2f2; position: relative;">
                                <i class="fas fa-signature" style="font-size: 32px; color: #ef4444; margin-bottom: 10px;"></i>
                                <p style="color: #ef4444; font-weight: 500;">Signature</p>
                                <span style="position: absolute; top: 10px; right: 10px; background: #ef4444; color: white; padding: 2px 8px; border-radius: 10px; font-size: 12px;">*</span>
                            </div>
                        </div>
                    </div>
                `;
                break;

            case 'text-field':
                elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="text-field">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                            <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
                        </div>
                        <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
                        <div class="element-content">
                            <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">Text Field</label>
                            <input type="text" placeholder="Enter text..." style="width: 100%; padding: 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px;">
                        </div>
                    </div>
                `;
                break;

            case 'date':
                elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="date">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                            <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
                        </div>
                        <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
                        <div class="element-content">
                            <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">Date</label>
                            <input type="date" style="width: 100%; padding: 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px;">
                        </div>
                    </div>
                `;
                break;

            case 'table':
                elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="table">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                            <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
                        </div>
                        <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
                        <div class="element-content">
                            <table style="width: 100%; border-collapse: collapse;">
                                <thead>
                                    <tr style="background: #f3f4f6;">
                                        <th style="padding: 10px; border: 1px solid #d1d5db; text-align: left;">Header 1</th>
                                        <th style="padding: 10px; border: 1px solid #d1d5db; text-align: left;">Header 2</th>
                                        <th style="padding: 10px; border: 1px solid #d1d5db; text-align: left;">Header 3</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td contenteditable="true" style="padding: 10px; border: 1px solid #d1d5db;">Data 1</td>
                                        <td contenteditable="true" style="padding: 10px; border: 1px solid #d1d5db;">Data 2</td>
                                        <td contenteditable="true" style="padding: 10px; border: 1px solid #d1d5db;">Data 3</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
                break;

            case 'checkbox':
                elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="checkbox">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                            <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
                        </div>
                        <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
                        <div class="element-content">
                            <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                                <input type="checkbox" style="width: 18px; height: 18px; cursor: pointer;">
                                <span contenteditable="true" style="font-size: 14px; color: #374151;">Checkbox Label</span>
                            </label>
                        </div>
                    </div>
                `;
                break;

            case 'initials':
                elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="initials">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                            <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
                        </div>
                        <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
                        <div class="element-content">
                            <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">Initials</label>
                            <div style="padding: 30px; border: 2px dashed #3b82f6; border-radius: 6px; text-align: center; background: #eff6ff;">
                                <i class="fas fa-user-edit" style="font-size: 28px; color: #3b82f6; margin-bottom: 8px;"></i>
                                <p style="color: #3b82f6; font-weight: 500; font-size: 14px;">IN</p>
                            </div>
                        </div>
                    </div>
                `;
                break;

            default:
                elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="${type}">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
                        </div>
                        <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
                        <div class="element-content" style="padding: 20px; border: 1px dashed #d1d5db; text-align: center;">
                            <p>${type} element</p>
                        </div>
                    </div>
                `;
        }

        const $element = $(elementHTML);
        $(container).append($element);

        // Select the new element
        selectElement($element[0]);
    };

    // Select Element - only show text toolbar for text elements
    const selectElement = (element) => {
        // Remove previous selection
        $('.doc-element').removeClass('selected');

        // Always hide text formatting toolbar first
        $('#textFormattingToolbar').removeClass('show');

        // Add selection
        $(element).addClass('selected');
        selectedElement = element;

        // Show properties panel
        $('#rightPanel').removeClass('hidden');

        // Only show text formatting toolbar for text elements
        const type = $(element).data('type');
        if (type === 'text') {
            // Small delay to ensure proper rendering
            setTimeout(() => {
                $('#textFormattingToolbar').addClass('show');

                // Update the dropdown to show current text style
                const $content = $(element).find('.element-content');
                const firstEditableElement = $content.find('[contenteditable="true"]').first();
                if (firstEditableElement.length) {
                    updateTextStyleDropdown(firstEditableElement[0]);
                }
            }, 50);
        }

        // Load current properties
        loadElementProperties(element);
    };

    // Load Element Properties
    const loadElementProperties = (element) => {
        const $content = $(element).find('.element-content');

        // Background color
        const bgColor = $content.css('background-color');
        $('#bgColor').val(rgbToHex(bgColor));

        // Margins
        $('#marginTop').val(parseInt($content.css('margin-top')) || 0);
        $('#marginRight').val(parseInt($content.css('margin-right')) || 0);
        $('#marginBottom').val(parseInt($content.css('margin-bottom')) || 0);
        $('#marginLeft').val(parseInt($content.css('margin-left')) || 0);

        // Padding
        $('#paddingTop').val(parseInt($content.css('padding-top')) || 0);
        $('#paddingRight').val(parseInt($content.css('padding-right')) || 0);
        $('#paddingBottom').val(parseInt($content.css('padding-bottom')) || 0);
        $('#paddingLeft').val(parseInt($content.css('padding-left')) || 0);
    };

    // Update Element Property
    const updateElementProperty = () => {
        if (!selectedElement) return;

        const $content = $(selectedElement).find('.element-content');
        const bgColor = $('#bgColor').val();

        $content.css('background-color', bgColor);
    };

    // Update Element Margin
    const updateElementMargin = () => {
        if (!selectedElement) return;

        const $content = $(selectedElement).find('.element-content');

        $content.css({
            'margin-top': $('#marginTop').val() + 'px',
            'margin-right': $('#marginRight').val() + 'px',
            'margin-bottom': $('#marginBottom').val() + 'px',
            'margin-left': $('#marginLeft').val() + 'px'
        });
    };

    // Update Element Padding
    const updateElementPadding = () => {
        if (!selectedElement) return;

        const $content = $(selectedElement).find('.element-content');

        $content.css({
            'padding-top': $('#paddingTop').val() + 'px',
            'padding-right': $('#paddingRight').val() + 'px',
            'padding-bottom': $('#paddingBottom').val() + 'px',
            'padding-left': $('#paddingLeft').val() + 'px'
        });
    };

    // Helper: RGB to Hex
    const rgbToHex = (rgb) => {
        if (!rgb || rgb === 'transparent') return '#ffffff';

        const match = rgb.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
        if (!match) return '#ffffff';

        const hex = (x) => ("0" + parseInt(x).toString(16)).slice(-2);
        return "#" + hex(match[1]) + hex(match[2]) + hex(match[3]);
    };

    // Add New Page
    const addNewPage = () => {
        const pageCount = $('.page-container').length;
        const newPageId = `page-${pageCount + 1}`;

        const newPage = `
            <div class="page-container" id="${newPageId}" data-page="${pageCount + 1}">
            </div>
        `;

        $('#addPageBtn').before(newPage);

        // Make new page droppable
        const pageEl = document.getElementById(newPageId);
        pageEl.addEventListener('dragover', handleDragOver);
        pageEl.addEventListener('drop', handleDrop);
    };

    // Save Template
    const saveTemplate = async () => {
        const templateData = {
            name: 'New Template',
            pages: []
        };

        $('.page-container').each(function () {
            const pageData = {
                pageNumber: $(this).data('page'),
                elements: []
            };

            $(this).find('.doc-element').each(function () {
                const elementData = {
                    id: $(this).attr('id'),
                    type: $(this).data('type'),
                    content: $(this).find('.element-content').html()
                };
                pageData.elements.push(elementData);
            });

            templateData.pages.push(pageData);
        });

        try {
            const response = await fetch('/api/template/save', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(templateData)
            });

            if (response.ok) {
                alert('Template saved successfully!');
            } else {
                alert('Failed to save template');
            }
        } catch (error) {
            console.error('Error:', error);
            alert('An error occurred while saving');
        }
    };

    // Publish Template
    const publishTemplate = () => {
        alert('Publishing template...');
    };

    // Click outside to deselect
    $(document).on('click', function (e) {
        if (!$(e.target).closest('.doc-element, .right-panel, .text-formatting-toolbar').length) {
            $('.doc-element').removeClass('selected');
            selectedElement = null;
            // Hide text formatting toolbar when deselecting
            $('#textFormattingToolbar').removeClass('show');
        }
    });

    // Detect current text style when clicking on contenteditable elements
    $(document).on('click focus keyup', '[contenteditable="true"]', function (e) {
        e.stopPropagation();
        updateTextStyleDropdown(this);
    });

    // Also update when selecting text
    $(document).on('mouseup', '[contenteditable="true"]', function () {
        updateTextStyleDropdown(this);
    });

    // Text style control
    $('#textStyle').on('change', function () {
        const style = $(this).val();
        applyTextStyle(style);
    });

    // Apply Text Style (Heading 1, Heading 2, etc.)
    const applyTextStyle = (style) => {
        if (!selectedElement) return;

        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;

        const $element = $(selectedElement);
        const $content = $element.find('.element-content');

        // Get the current contenteditable element or create a new one
        let targetElement = $(selection.anchorNode).closest('[contenteditable="true"]');

        if (!targetElement.length) {
            // If no contenteditable element is selected, target the first one
            targetElement = $content.find('[contenteditable="true"]').first();
        }

        if (!targetElement.length) return;

        // Style configurations matching the original website
        const styleConfig = {
            'normal': {
                tag: 'p',
                fontSize: '14px',
                fontWeight: 'normal',
                lineHeight: '1.6',
                margin: '0 0 10px 0'
            },
            'heading1': {
                tag: 'h1',
                fontSize: '48px',
                fontWeight: '700',
                lineHeight: '1.2',
                margin: '0 0 16px 0'
            },
            'heading2': {
                tag: 'h2',
                fontSize: '32px',
                fontWeight: '600',
                lineHeight: '1.3',
                margin: '0 0 14px 0'
            },
            'heading3': {
                tag: 'h3',
                fontSize: '24px',
                fontWeight: '600',
                lineHeight: '1.4',
                margin: '0 0 12px 0'
            },
            'heading4': {
                tag: 'h4',
                fontSize: '20px',
                fontWeight: '600',
                lineHeight: '1.4',
                margin: '0 0 10px 0'
            },
            'heading5': {
                tag: 'h5',
                fontSize: '16px',
                fontWeight: '600',
                lineHeight: '1.5',
                margin: '0 0 8px 0'
            }
        };

        const config = styleConfig[style] || styleConfig['normal'];

        // Get current content and styles
        const currentContent = targetElement.html();
        const currentAlign = targetElement.css('text-align') || 'left';
        const currentColor = targetElement.css('color') || '#111827';
        const currentFontFamily = targetElement.css('font-family') || 'Open Sans';

        // Create new element with the selected tag
        const newElement = $(`<${config.tag} contenteditable="true"></${config.tag}>`);

        // Apply styles (including preserved font family)
        newElement.css({
            'font-family': currentFontFamily,
            'font-size': config.fontSize,
            'font-weight': config.fontWeight,
            'line-height': config.lineHeight,
            'margin': config.margin,
            'text-align': currentAlign,
            'color': currentColor
        });

        // Set content
        newElement.html(currentContent);

        // Replace the old element
        targetElement.replaceWith(newElement);

        // Set focus back to the new element
        newElement.focus();

        // Update the dropdowns to reflect the current style
        $('#textStyle').val(style);
        updateTextStyleDropdown(newElement[0]);
    };

    // Update text style dropdown based on current element
    const updateTextStyleDropdown = (element) => {
        if (!element) return;

        const tagName = element.tagName.toLowerCase();

        // Map HTML tags to dropdown values
        const tagToStyle = {
            'h1': 'heading1',
            'h2': 'heading2',
            'h3': 'heading3',
            'h4': 'heading4',
            'h5': 'heading5',
            'p': 'normal',
            'div': 'normal'
        };

        const style = tagToStyle[tagName] || 'normal';

        // Update the dropdown without triggering change event
        $('#textStyle').val(style);

        // Also update font family and size if they exist in inline styles
        const $el = $(element);

        // Update font family dropdown with improved detection
        const fontFamily = $el.css('font-family');
        if (fontFamily) {
            // Clean up font family string (remove quotes and fallbacks)
            const cleanFont = fontFamily.split(',')[0].replace(/['"]/g, '').trim();

            let fontMatched = false;
            $('#fontFamily option').each(function () {
                const optionValue = $(this).val();
                // Compare both ways - with and without quotes
                if (optionValue.toLowerCase() === cleanFont.toLowerCase() ||
                    optionValue.replace(/['"]/g, '').toLowerCase() === cleanFont.toLowerCase()) {
                    $('#fontFamily').val(optionValue);
                    fontMatched = true;
                    return false; // break the loop
                }
            });

            // If no match found, default to Open Sans
            if (!fontMatched) {
                $('#fontFamily').val('Open Sans');
            }
        } else {
            // Default to Open Sans if no font-family detected
            $('#fontFamily').val('Open Sans');
        }

        // Update font size dropdown
        const fontSize = $el.css('font-size');
        if (fontSize) {
            const sizeInPx = Math.round(parseFloat(fontSize)) + 'px';
            // Check if this size exists in the dropdown
            const sizeExists = $(`#fontSize option[value="${sizeInPx}"]`).length > 0;
            if (sizeExists) {
                $('#fontSize').val(sizeInPx);
            } else {
                // Find the closest size or default to 32px
                $('#fontSize').val('32px');
            }
        }

        // Update alignment buttons
        const textAlign = $el.css('text-align') || 'left';
        $('.text-formatting-toolbar [data-command^="justify"]').removeClass('active');

        const alignmentMap = {
            'left': 'justifyLeft',
            'center': 'justifyCenter',
            'right': 'justifyRight',
            'justify': 'justifyFull'
        };

        const alignCommand = alignmentMap[textAlign];
        if (alignCommand) {
            $(`.text-formatting-toolbar [data-command="${alignCommand}"]`).addClass('active');
        }

        // Update formatting buttons (bold, italic, underline, strikethrough)
        updateFormattingButtons(element);
    };

    // Update formatting button states based on current selection
    const updateFormattingButtons = (element) => {
        const $el = $(element);

        // Check bold
        const fontWeight = $el.css('font-weight');
        const isBold = parseInt(fontWeight) >= 600 || fontWeight === 'bold';
        $('[data-command="bold"]').toggleClass('active', isBold);

        // Check italic
        const fontStyle = $el.css('font-style');
        const isItalic = fontStyle === 'italic';
        $('[data-command="italic"]').toggleClass('active', isItalic);

        // Check underline
        const textDecoration = $el.css('text-decoration');
        const isUnderline = textDecoration.includes('underline');
        $('[data-command="underline"]').toggleClass('active', isUnderline);

        // Check strikethrough
        const isStrikethrough = textDecoration.includes('line-through');
        $('[data-command="strikethrough"]').toggleClass('active', isStrikethrough);
    };

    // Handle text formatting (bold, italic, underline, strikethrough)
    const handleTextFormatting = (command) => {
        if (!selectedElement) return;

        const selection = window.getSelection();

        // If there's a text selection
        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            // Use execCommand for the selection
            document.execCommand(command, false, null);

            // Force update the formatting buttons
            setTimeout(() => {
                const element = $(selection.anchorNode).closest('[contenteditable="true"]')[0];
                if (element) {
                    updateFormattingButtons(element);
                }
            }, 10);
        } else {
            // No selection - apply to the focused element
            const focusedElement = document.activeElement;

            if (focusedElement && $(focusedElement).attr('contenteditable') === 'true') {
                const $el = $(focusedElement);

                // Apply the formatting style
                switch (command) {
                    case 'bold':
                        const currentWeight = $el.css('font-weight');
                        const isBold = parseInt(currentWeight) >= 600 || currentWeight === 'bold';
                        $el.css('font-weight', isBold ? 'normal' : 'bold');
                        break;

                    case 'italic':
                        const currentStyle = $el.css('font-style');
                        $el.css('font-style', currentStyle === 'italic' ? 'normal' : 'italic');
                        break;

                    case 'underline':
                        const currentDecoration = $el.css('text-decoration-line') || $el.css('text-decoration');
                        const hasUnderline = currentDecoration.includes('underline');

                        if (hasUnderline) {
                            // Remove underline, keep strikethrough if present
                            if (currentDecoration.includes('line-through')) {
                                $el.css('text-decoration', 'line-through');
                            } else {
                                $el.css('text-decoration', 'none');
                            }
                        } else {
                            // Add underline, keep strikethrough if present
                            if (currentDecoration.includes('line-through')) {
                                $el.css('text-decoration', 'underline line-through');
                            } else {
                                $el.css('text-decoration', 'underline');
                            }
                        }
                        break;

                    case 'strikeThrough':
                        const currentDeco = $el.css('text-decoration-line') || $el.css('text-decoration');
                        const hasStrike = currentDeco.includes('line-through');

                        if (hasStrike) {
                            // Remove strikethrough, keep underline if present
                            if (currentDeco.includes('underline')) {
                                $el.css('text-decoration', 'underline');
                            } else {
                                $el.css('text-decoration', 'none');
                            }
                        } else {
                            // Add strikethrough, keep underline if present
                            if (currentDeco.includes('underline')) {
                                $el.css('text-decoration', 'underline line-through');
                            } else {
                                $el.css('text-decoration', 'line-through');
                            }
                        }
                        break;
                }

                updateFormattingButtons(focusedElement);
            }
        }
    };

    return {
        init
    };
})();

// Initialize on DOM ready
$(document).ready(() => {
    TemplateDesigner.init();
});