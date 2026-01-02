"use strict";

const TemplateDesigner = (() => {
    let selectedElement = null;
    let elementCounter = 0;
    let savedSelection = null;
    let currentLinkElement = null;
    let isInitializing = true;

    // ✅ Undo/Redo functionality
    let undoStack = [];
    let redoStack = [];
    const MAX_HISTORY = 50;
    let isRestoring = false;
    let typingTimer;
    let pendingTypingState = false;

    // Global variables
    let selectedFolder = 'my-media';
    let currentStorage = 'media';

    const A4_HEIGHT_PX = 1123; // A4 height at 96 DPI (297mm)
    const A4_WIDTH_PX = 794;   // A4 width at 96 DPI (210mm)
    const PAGE_PADDING = 80;   // Top and bottom padding
    const AVAILABLE_HEIGHT = A4_HEIGHT_PX - PAGE_PADDING;

    // ✅ ADD: Global variable to store users
    let usersCache = null;
    let customFieldsCache = null;

    // Initialize
    const init = () => {
        initEventListeners();
        initDragAndDrop();
        initElementReordering(); // ✅ ADD THIS LINE

        $('#rightPanel').addClass('hidden');
        $('#textFormattingToolbar').removeClass('show');

        // ✅ ADD THIS LINE HERE - Add menu to existing pages on initialization
        addMenuToExistingPages();

        setTimeout(() => {
            if (!isInitializing) {
                saveState();
            }
        }, 100);
    };

    // ✅ IMPROVED: Save current state to undo stack
    const saveState = () => {
        if (isRestoring) return;

        // ✅ ADD: Debounce to prevent rapid duplicate saves
        clearTimeout(saveStateDebounceTimer);

        saveStateDebounceTimer = setTimeout(() => {
            const currentState = captureState();

            if (undoStack.length > 0) {
                const lastState = undoStack[undoStack.length - 1];
                if (JSON.stringify(lastState) === JSON.stringify(currentState)) {
                    return; // ✅ Prevent duplicate states
                }
            }

            undoStack.push(currentState);

            if (undoStack.length > MAX_HISTORY) {
                undoStack.shift();
            }

            redoStack = []; // ✅ Clear redo stack on new action
            pendingTypingState = false;

            updateUndoRedoButtons();
        }, 100); // 100ms debounce
    };
    // ✅ Capture current state of all pages and elements
    const captureState = () => {
        const state = {
            templateName: $('#templateName').val() || 'New Template',
            pages: [],
            elementCounter: elementCounter,
            selectedElementId: selectedElement ? $(selectedElement).attr('id') : null
        };

        $('.page-container').each(function () {
            const pageData = {
                id: $(this).attr('id'),
                pageNumber: $(this).data('page'),
                elements: []
            };

            $(this).find('.doc-element').each(function () {
                const $element = $(this);
                const elementData = {
                    id: $element.attr('id'),
                    type: $element.data('type'),
                    html: $element[0].outerHTML,
                    selected: $element.hasClass('selected')
                };
                pageData.elements.push(elementData);
            });

            state.pages.push(pageData);
        });

        return state;
    };

    // ✅ FIXED: Restore state with proper event listener reattachment
    // ✅ ADD: Missing variable
    let saveStateDebounceTimer;

    // ✅ FIXED: Restore state with proper HTML normalization
    const restoreState = (state) => {
        if (!state) return;
        isRestoring = true;

        // ✅ ADD: Restore template name
        if (state.templateName) {
            $('#templateName').val(state.templateName);
        }

        $('.page-container').not(':first').remove();
        $('.page-container:first').empty().attr('id', 'page-1').data('page', 1);

        state.pages.forEach((pageData, index) => {
            let $page;

            if (index === 0) {
                $page = $('.page-container:first');
                $page.attr('id', pageData.id).data('page', pageData.pageNumber);
            } else {
                const newPage = `
                <div class="page-container" id="${pageData.id}" data-page="${pageData.pageNumber}">
                </div>
            `;
                $('#addPageBtn').before(newPage);
                $page = $(`#${pageData.id}`);

                const pageEl = document.getElementById(pageData.id);
                pageEl.addEventListener('dragover', handleDragOver);
                pageEl.addEventListener('drop', handleDrop);
            }

            pageData.elements.forEach(elementData => {
                $page.append(elementData.html);

                const $restoredElement = $page.find(`#${elementData.id}`);

                // ✅ CRITICAL FIX: Clean up HTML and restore contenteditable
                if (elementData.type === 'text' || elementData.type === 'table') {
                    // ✅ NEW: Remove empty paragraphs and normalize HTML
                    cleanupTextElement($restoredElement);

                    // Restore contenteditable on text elements
                    $restoredElement.find('h1, h2, h3, h4, h5, h6, p, td, div').each(function () {
                        const tagName = this.tagName.toLowerCase();

                        if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'td'].includes(tagName)) {
                            this.contentEditable = 'true';
                            $(this).attr('contenteditable', 'true');
                            $(this).attr('tabindex', '0');
                        }
                    });
                }

                // Reattach click handlers for text and table elements
                // Inside restoreState, around line 200
                if (elementData.type === 'text' || elementData.type === 'table') {
                    const $content = $restoredElement.find('.element-content');

                    // ✅ NEW: Make the container editable if it's a text element
                    if (elementData.type === 'text') {
                        $content.attr('contenteditable', 'true');
                        $content[0].contentEditable = 'true';

                        // Remove contenteditable from children
                        $content.find('[contenteditable="true"]').each(function () {
                            $(this).removeAttr('contenteditable');
                            this.contentEditable = 'inherit';
                        });
                    }

                    // For tables, keep td contenteditable
                    if (elementData.type === 'table') {
                        $content.find('td').each(function () {
                            this.contentEditable = 'true';
                            $(this).attr('contenteditable', 'true');
                        });
                    }
                }

                // Handle image elements
                if (elementData.type === 'image') {
                    const $content = $restoredElement.find('.element-content');
                    $content.find('.image-upload').remove();

                    const fileInput = document.createElement('input');
                    fileInput.type = 'file';
                    fileInput.accept = 'image/*';
                    fileInput.style.display = 'none';
                    fileInput.className = 'image-upload';

                    $content.append(fileInput);
                }

                // Restore positioning for absolute elements
                if (['signature', 'text-field', 'date', 'initials', 'checkbox'].includes(elementData.type)) {
                    //console.log(`✅ Restored ${elementData.type} element with position`);
                }
            });
        });

        elementCounter = state.elementCounter;

        // Restore selection
        if (state.selectedElementId) {
            const $selectedEl = $(`#${state.selectedElementId}`);
            if ($selectedEl.length) {
                selectElement($selectedEl[0]);
            }
        } else {
            $('.doc-element').removeClass('selected');
            selectedElement = null;
            $('#rightPanel').addClass('hidden');
            $('#textFormattingToolbar').removeClass('show');
        }

        updateUndoRedoButtons();

        isRestoring = false;

        //console.log('✅ State restored successfully without extra lines');
    };

    // ✅ NEW: Function to clean up text elements (remove empty paragraphs, normalize HTML)
    const cleanupTextElement = ($element) => {
        const $content = $element.find('.element-content');

        // Find all paragraphs and headings
        $content.find('h1, h2, h3, h4, h5, h6, p').each(function () {
            const $para = $(this);
            const text = $para.text().trim();
            const html = $para.html().trim();

            // ✅ Remove completely empty paragraphs
            if (!text && (!html || html === '<br>' || html === '&nbsp;')) {
                //console.log('🧹 Removing empty paragraph:', $para[0].outerHTML);
                $para.remove();
                return;
            }

            // ✅ Remove paragraphs with only whitespace
            if (!text && html.replace(/&nbsp;/g, '').replace(/<br\s*\/?>/g, '').trim() === '') {
                //console.log('🧹 Removing whitespace-only paragraph');
                $para.remove();
                return;
            }

            // ✅ Normalize line breaks (remove excessive <br> tags)
            if (html.includes('<br>')) {
                // Replace multiple consecutive <br> with single <br>
                const normalizedHtml = html.replace(/(<br\s*\/?>\s*){2,}/gi, '<br>');
                if (normalizedHtml !== html) {
                    $para.html(normalizedHtml);
                    //console.log('🧹 Normalized line breaks');
                }
            }
        });

        //console.log('✅ Text element cleaned up');
    };

    // ✅ NEW: Manual cleanup function - removes ALL empty paragraphs from selected element
    const cleanupEmptyLines = () => {
        if (!selectedElement) {
            //toastr.warning('Please select a text element first');
            return;
        }

        const $element = $(selectedElement);
        const elementType = $element.data('type');

        if (elementType !== 'text' && elementType !== 'table') {
            //toastr.warning('This feature only works with text elements');
            return;
        }

        const $content = $element.find('.element-content');
        let removedCount = 0;

        // Find and remove empty paragraphs
        $content.find('h1, h2, h3, h4, h5, h6, p').each(function () {
            const $para = $(this);
            const text = $para.text().trim();
            const html = $para.html().trim();

            // Check if paragraph is empty or contains only whitespace/breaks
            const isEmpty = !text && (!html ||
                html === '<br>' ||
                html === '&nbsp;' ||
                html.replace(/&nbsp;/g, '').replace(/<br\s*\/?>/g, '').trim() === '');

            if (isEmpty) {
                //console.log('🧹 Removing empty line:', $para[0].tagName);
                $para.remove();
                removedCount++;
            }
        });

        if (removedCount > 0) {
            //toastr.success(`Removed ${removedCount} empty line${removedCount > 1 ? 's' : ''}`);
            setTimeout(() => saveState(), 100);
        } else {
            //toastr.info('No empty lines found');
        }
    };

    // ✅ FIXED: Save typing state before undo
    const undo = () => {
        if (pendingTypingState) {
            clearTimeout(typingTimer);
            saveState();
        }

        if (undoStack.length <= 1) return;

        const currentState = undoStack.pop();
        redoStack.push(currentState);

        const previousState = undoStack[undoStack.length - 1];
        restoreState(previousState);
    };

    // ✅ Redo last undone action
    const redo = () => {
        if (redoStack.length === 0) return;

        const stateToRestore = redoStack.pop();
        undoStack.push(stateToRestore);

        restoreState(stateToRestore);
    };

    // ✅ Update undo/redo button states
    const updateUndoRedoButtons = () => {
        const $undoBtn = $('#btnUndo');
        const $redoBtn = $('#btnRedo');

        if (undoStack.length <= 1) {
            $undoBtn.prop('disabled', true).css('opacity', '0.5').css('cursor', 'not-allowed');
        } else {
            $undoBtn.prop('disabled', false).css('opacity', '1').css('cursor', 'pointer');
        }

        if (redoStack.length === 0) {
            $redoBtn.prop('disabled', true).css('opacity', '0.5').css('cursor', 'not-allowed');
        } else {
            $redoBtn.prop('disabled', false).css('opacity', '1').css('cursor', 'pointer');
        }
    };

    // Event Listeners
    const initEventListeners = () => {
        $('#btnUndo').on('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            undo();
        });

        $('#btnRedo').on('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            redo();
        });

        $(document).on('keydown', function (e) {
            // ✅ Define allowed navigation/editing keys
            const allowedKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
                'Delete', 'Backspace', 'Home', 'End', 'PageUp', 'PageDown',
                'Enter', 'Tab'];

            if ($(e.target).attr('contenteditable') === 'true') {
                // ✅ FIRST: Check for undo/redo shortcuts
                if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'y')) {
                    // Don't return - let it fall through to handlers below
                }
                // ✅ SECOND: Allow navigation and editing keys
                else if (allowedKeys.includes(e.key)) {
                    return; // Let the browser handle these naturally
                }
                // ✅ THIRD: Block all other keys when editing
                else {
                    return; // Block other global shortcuts
                }
            }

            // ✅ Global keyboard shortcuts (undo/redo)
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                undo();
            }
            else if (((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'z') ||
                (e.ctrlKey && e.key === 'y')) {
                e.preventDefault();
                redo();
            }
        });

        $('#btnAddElement').off('click').on('click', () => toggleSidebar('left'));
        $('#closeSidebar').off('click').on('click', () => $('#leftSidebar').addClass('hidden'));
        $('#closeProperties').off('click').on('click', () => $('#rightPanel').addClass('hidden'));

        // Add these event handlers inside the initEventListeners function

        // Page menu button click
        $(document).off('click.pageMenuBtn').on('click.pageMenuBtn', '.page-menu-btn', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const pageId = $(this).data('page-id');
            const $menu = $(`.page-dropdown-menu[data-page-id="${pageId}"]`);

            // Close all other menus
            $('.page-dropdown-menu').not($menu).hide();

            // Toggle this menu
            $menu.toggle();

            //console.log('📋 Page menu toggled for:', pageId);
        });

        // Page delete option click
        $(document).off('click.pageDeleteOption').on('click.pageDeleteOption', '.page-delete-option', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const pageId = $(this).data('page-id');

            // Hide the menu
            $('.page-dropdown-menu').hide();

            // Show confirmation modal
            if (pageId) {
                //console.log('🗑️ Delete clicked for page:', pageId);
                showDeletePageConfirmation(pageId);
            }
        });

        // Close dropdown when clicking outside
        $(document).off('click.closePageDropdown').on('click.closePageDropdown', function (e) {
            if (!$(e.target).closest('.page-menu-container').length) {
                $('.page-dropdown-menu').hide();
            }
        });

        // Hover effects
        $(document).off('mouseenter.pageMenuBtn').on('mouseenter.pageMenuBtn', '.page-menu-btn', function () {
            $(this).css('background', '#f3f4f6');
        });

        $(document).off('mouseleave.pageMenuBtn').on('mouseleave.pageMenuBtn', '.page-menu-btn', function () {
            $(this).css('background', 'white');
        });

        $(document).off('mouseenter.pageDeleteOption').on('mouseenter.pageDeleteOption', '.page-delete-option', function () {
            $(this).css('background', '#fef2f2');
        });

        $(document).off('mouseleave.pageDeleteOption').on('mouseleave.pageDeleteOption', '.page-delete-option', function () {
            $(this).css('background', 'transparent');
        });

        // ✅ FIX 2: Prevent duplicate handlers on document-level events
        //$(document).on('click', '.doc-element:not([data-type="image"])', function (e) {
        //    if (!$(e.target).closest('.element-toolbar-btn').length) {
        //        e.stopPropagation();
        //        selectElement(this);
        //    }
        //});

        // Update the image element click handler to open media modal
        $(document).off('click.imageElement').on('click.imageElement', '.doc-element[data-type="image"]', function (e) {
            const $docElement = $(this);
            const $target = $(e.target);

            // Ignore toolbar button clicks
            if ($target.closest('.element-toolbar-btn').length) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();

            const $img = $docElement.find('img');
            const wasSelected = $docElement.hasClass('selected');

            //console.log('📸 Image clicked, wasSelected:', wasSelected);

            // If clicking on uploaded image
            if ($target.is('img')) {
                if (wasSelected) {
                    // DESELECT
                    //console.log('🔵 Deselecting image');
                    $docElement.removeClass('selected');
                    selectedElement = null;
                    $('#rightPanel').addClass('hidden');
                    $('#textFormattingToolbar').removeClass('show');
                } else {
                    // SELECT
                    //console.log('🟢 Selecting image');
                    selectElement($docElement[0]);
                }
                return false;
            }

            // ✅ REMOVED: Modal opening logic when clicking placeholder
            // Now clicking placeholder will only select the element

            // If clicking on background area (placeholder or background)
            if (wasSelected) {
                // Already selected - deselect
                //console.log('🔵 Deselecting via background click');
                $docElement.removeClass('selected');
                selectedElement = null;
                $('#rightPanel').addClass('hidden');
                $('#textFormattingToolbar').removeClass('show');
            } else {
                // Not selected - select
                //console.log('🟢 Selecting via background click');
                selectElement($docElement[0]);
            }

            return false;
        });

        $(document).off('click.uploadBtn').on('click.uploadBtn', '.element-toolbar-btn[data-action="upload"]', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const $element = $(this).closest('.doc-element');
            const $fileInput = $element.find('.image-upload');

            if ($fileInput.length) {
                $fileInput[0].click();
            }

            return false;
        });

        // Replace the upload button handler (around line 301) with this debugging version:

        // Replace the upload button handler (around line 301) with this improved version:

        // ✅ FIXED: Upload button handler with better element targeting
        //$(document).off('click.uploadBtn').on('click.uploadBtn', '.element-toolbar-btn[data-action="upload"]', function (e) {
        //    e.preventDefault();
        //    e.stopPropagation();

        //    //console.log('✅ Upload button clicked');

        //    const $element = $(this).closest('.doc-element');
        //    //console.log('📦 Element found:', $element.length);
        //    //console.log('📦 Element type:', $element.data('type'));

        //    // Make sure we're working with an image element
        //    if ($element.data('type') !== 'image') {
        //        console.error('❌ Not an image element');
        //        return false;
        //    }

        //    let $fileInput = $element.find('.image-upload');
        //    //console.log('📁 File input found:', $fileInput.length);

        //    // If file input doesn't exist, create it
        //    if ($fileInput.length === 0) {
        //        //console.log('🔧 Creating new file input');
        //        $element.find('.element-content').append('<input type="file" accept="image/*" style="display: none;" class="image-upload">');
        //        $fileInput = $element.find('.image-upload');
        //        //console.log('📁 New file input created:', $fileInput.length);
        //    }

        //    if ($fileInput.length) {
        //        //console.log('🚀 Triggering file input click');
        //        $fileInput[0].click();
        //    } else {
        //        console.error('❌ Still no file input found');
        //        //console.log('Element HTML:', $element[0].outerHTML);
        //    }

        //    return false;
        //});

        // ✅ CONSOLIDATED: File input change handler
        $(document).off('change.imageUpload').on('change.imageUpload', '.image-upload', function (e) {
            e.stopPropagation();
            const file = e.target.files[0];
            if (file) {
                const $element = $(this).closest('.doc-element');
                const reader = new FileReader();
                reader.onload = function (event) {
                    $element.find('.element-content').html(`
                <img src="${event.target.result}" style="max-width: 100%; height: auto; border-radius: 6px; display: block; margin-left: auto; margin-right: auto;">
                <input type="file" accept="image/*" style="display: none;" class="image-upload">
            `);

                    selectElement($element[0]);
                    setTimeout(() => saveState(), 100);
                };
                reader.readAsDataURL(file);
            }

            // Reset the input so the same file can be selected again if needed
            this.value = '';
        });

        $(document).on('mousedown', '#textColor, #textColorBtn', function (e) {
            const selection = window.getSelection();
            if (selection.rangeCount > 0 && !selection.isCollapsed) {
                savedSelection = selection.getRangeAt(0).cloneRange();
            }
        });

        $('#textColorBtn').on('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            $('#textColor').click();
        });

        $('#btnAddLink').on('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            openLinkModal();
        });

        $('#closeLinkModal, #cancelLinkBtn').on('click', function (e) {
            e.preventDefault();
            closeLinkModal();
        });

        $('#saveLinkBtn').on('click', function (e) {
            e.preventDefault();
            saveLinkFromModal();
        });

        $('#removeLinkBtn').on('click', function (e) {
            e.preventDefault();
            removeLinkFromModal();
        });

        $('#linkModal').on('click', function (e) {
            if ($(e.target).is('#linkModal')) {
                closeLinkModal();
            }
        });

        $(document).on('click', '[contenteditable="true"] a', function (e) {
            if (e.ctrlKey || e.metaKey) {
                return true;
            }

            e.preventDefault();
            e.stopPropagation();

            const selection = window.getSelection();
            const range = document.createRange();
            range.selectNodeContents(this);
            selection.removeAllRanges();
            selection.addRange(range);
            savedSelection = range.cloneRange();

            currentLinkElement = this;
            openLinkModal();
        });

        $(document).on('mousedown', '[contenteditable="true"] a', function (e) {
            if (e.ctrlKey || e.metaKey) {
                return true;
            }
            e.preventDefault();
        });

        // ✅ FIXED: Text formatting toolbar handler (around line 440)
        // ✅ FIXED: Text formatting toolbar handler (around line 455)
        $('.text-formatting-toolbar').on('click', '[data-command]', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const command = $(this).data('command');

            if (['justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull'].includes(command)) {
                handleAlignment(command);
                $('.text-formatting-toolbar [data-command^="justify"]').removeClass('active');
                $(this).addClass('active');
            } else if (['bold', 'italic', 'underline', 'strikeThrough'].includes(command)) {
                // ✅ FIX: Always try to restore selection if it exists
                if (savedSelection) {
                    try {
                        const selection = window.getSelection();
                        selection.removeAllRanges();
                        selection.addRange(savedSelection.cloneRange()); // ✅ Use cloneRange()
                        //console.log('✅ Restored selection for button click');
                    } catch (error) {
                        console.error('❌ Failed to restore selection:', error);
                    }
                }

                // ✅ Apply formatting (this will work on the restored selection)
                handleTextFormatting(command);

                // Toggle button state
                $(this).toggleClass('active');

                // ✅ Save new selection after formatting
                setTimeout(() => {
                    const selection = window.getSelection();
                    if (selection.rangeCount > 0) {
                        savedSelection = selection.getRangeAt(0).cloneRange();
                        //console.log('✅ Saved new selection after formatting');
                    }
                }, 10);
            } else {
                document.execCommand(command, false, null);
                $(this).toggleClass('active');
            }

            setTimeout(() => saveState(), 100);
        });

        // Replace the font family change handler (around line 520-565)
        $('#fontFamily').on('change', function () {
            const selectedFont = $(this).val();

            if (!selectedElement) {
                console.warn('⚠️ No element selected');
                return;
            }

            const selection = window.getSelection();
            const $element = $(selectedElement);

            // ✅ NEW: Ensure the font is loaded in the document
            ensureFontLoaded(selectedFont);

            // ✅ FIX 1: Handle text selection case
            if (selection.rangeCount > 0 && !selection.isCollapsed) {
                // User has selected text - apply font to selection only
                const range = selection.getRangeAt(0);

                try {
                    // Save the selection first
                    savedSelection = range.cloneRange();

                    // Create a span wrapper with the font
                    const span = document.createElement('span');
                    span.style.fontFamily = `"${selectedFont}", sans-serif`; // ✅ Use quotes and fallback

                    // Extract and wrap the selected content
                    const selectedContent = range.extractContents();
                    span.appendChild(selectedContent);
                    range.insertNode(span);

                    // Restore selection to the new span
                    const newRange = document.createRange();
                    newRange.selectNodeContents(span);
                    selection.removeAllRanges();
                    selection.addRange(newRange);

                    // Save new selection
                    savedSelection = newRange.cloneRange();

                    //console.log('✅ Font family applied to selection:', selectedFont);
                } catch (e) {
                    console.error('❌ Error applying font to selection:', e);
                }
            } else {
                // ✅ FIX 2: No selection - apply to active or all editable elements
                const focusedElement = document.activeElement;

                if (focusedElement && $(focusedElement).attr('contenteditable') === 'true') {
                    // Apply to the currently focused editable element
                    applyFontToElement(focusedElement, selectedFont);

                    //console.log('✅ Font family applied to focused element:', selectedFont);
                } else {
                    // Apply to all editable elements in the selected element
                    $element.find('[contenteditable="true"]').each(function () {
                        applyFontToElement(this, selectedFont);
                    });

                    //console.log('✅ Font family applied to all editable elements:', selectedFont);
                }
            }

            // ✅ CRITICAL: Update the dropdown to reflect current value
            $('#fontFamily').val(selectedFont);

            // ✅ CRITICAL: Save state after applying
            setTimeout(() => saveState(), 100);
        });

        // ✅ NEW: Helper function to apply font with proper formatting
        function applyFontToElement(element, fontName) {
            const $el = $(element);

            // ✅ Apply font with quotes and fallback
            const fontFamily = `"${fontName}", sans-serif`;

            // Apply using multiple methods for maximum compatibility
            $el.css('font-family', fontFamily);
            element.style.fontFamily = fontFamily;
            element.style.setProperty('font-family', fontFamily, 'important');

            //console.log(`✅ Applied font to ${element.tagName}:`, fontFamily);
        }

        // ✅ NEW: Ensure font is loaded in the document
        function ensureFontLoaded(fontName) {
            // Check if font link already exists
            const existingLink = document.querySelector(`link[data-font="${fontName}"]`);

            if (existingLink) {
                //console.log('✅ Font already loaded:', fontName);
                return;
            }

            // ✅ Map of fonts to Google Fonts URLs
            const googleFonts = {
                'Roboto': 'https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&display=swap',
                'Lato': 'https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700&display=swap',
                'Montserrat': 'https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700&display=swap',
                'Oswald': 'https://fonts.googleapis.com/css2?family=Oswald:wght@300;400;500;600;700&display=swap',
                'Source Sans Pro': 'https://fonts.googleapis.com/css2?family=Source+Sans+Pro:wght@300;400;600;700&display=swap',
                'Raleway': 'https://fonts.googleapis.com/css2?family=Raleway:wght@300;400;500;600;700&display=swap',
                'PT Sans': 'https://fonts.googleapis.com/css2?family=PT+Sans:wght@400;700&display=swap',
                'Merriweather': 'https://fonts.googleapis.com/css2?family=Merriweather:wght@300;400;700;900&display=swap',
                'Ubuntu': 'https://fonts.googleapis.com/css2?family=Ubuntu:wght@300;400;500;700&display=swap',
                'Playfair Display': 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700;800;900&display=swap',
                'Nunito': 'https://fonts.googleapis.com/css2?family=Nunito:wght@300;400;600;700;800&display=swap',
                'Poppins': 'https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap',
                'Lora': 'https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600;700&display=swap'
            };

            // Check if this font needs to be loaded from Google Fonts
            const fontUrl = googleFonts[fontName];

            if (fontUrl) {
                // Create link element to load font
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.href = fontUrl;
                link.setAttribute('data-font', fontName);

                document.head.appendChild(link);

                //console.log('✅ Loading font from Google Fonts:', fontName);

                // Wait for font to load before applying
                link.onload = () => {
                    //console.log('✅ Font loaded successfully:', fontName);
                };

                link.onerror = () => {
                    console.error('❌ Failed to load font:', fontName);
                };
            } else {
                // System font - no need to load
                //console.log('✅ Using system font:', fontName);
            }
        }

        $('#fontSize').on('change', function () {
            const size = $(this).val();
            const selection = window.getSelection();

            if (!selection.rangeCount || selection.isCollapsed) {
                const focused = document.activeElement;
                if (focused && focused.contentEditable === 'true') {
                    focused.style.fontSize = size;
                }
                return;
            }

            const range = selection.getRangeAt(0);
            let container = range.commonAncestorContainer;

            if (container.nodeType === 3) {
                container = container.parentElement;
            }

            // ✅ If already wrapped in font-size span → just update it
            if (container.tagName === 'SPAN' && container.style.fontSize) {
                container.style.fontSize = size;
                return;
            }

            // ✅ Otherwise wrap selection safely
            const span = document.createElement('span');
            span.style.fontSize = size;

            const contents = range.extractContents(); // extract ONCE
            span.appendChild(contents);
            range.insertNode(span);

            // restore selection
            selection.removeAllRanges();
            const newRange = document.createRange();
            newRange.selectNodeContents(span);
            selection.addRange(newRange);

            setTimeout(() => saveState(), 100);
        });

        $('#lineSpacing').on('change', function () {
            const lineHeight = $(this).val();
            applyLineSpacing(lineHeight);

            setTimeout(() => saveState(), 100);
        });

        $('#textColor').on('input change', function () {
            const color = $(this).val();

            $('#textColorIndicator').css('background-color', color);

            if (savedSelection && selectedElement) {
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(savedSelection);

                applyTextColor(color);

                if (selection.rangeCount > 0 && !selection.isCollapsed) {
                    savedSelection = selection.getRangeAt(0).cloneRange();
                }
            } else {
                applyTextColor(color);
            }

            setTimeout(() => saveState(), 100);
        });

        // ✅ ENHANCED: click/focus handler (around line 610)
        // ✅ UPDATED: Handle clicks on the entire content area
        $(document).on('click focus keyup', '[contenteditable="true"]', function (e) {
            if ($(e.target).is('a')) {
                return;
            }

            // Don't stop propagation - allow natural text selection
            // e.stopPropagation(); // ✅ REMOVED THIS

            const $docElement = $(this).closest('.doc-element');
            if ($docElement.length) {
                if (!$docElement.hasClass('selected')) {
                    selectElement($docElement[0]);
                } else {
                    updateTextStyleDropdown(this);
                }

                // Save selection
                const selection = window.getSelection();
                if (selection.rangeCount > 0) {
                    savedSelection = selection.getRangeAt(0).cloneRange();
                }
            }
        });

        // ✅ NEW: Prevent toolbar buttons from stealing focus (add around line 450)
        $('.text-formatting-toolbar').on('mousedown', '[data-command]', function (e) {
            // Prevent default mousedown behavior which would steal focus
            e.preventDefault();
        });

        // ✅ ENHANCED: mouseup handler (around line 620)
        // ✅ CRITICAL FIX: mouseup handler (line ~640)
        // Line ~640 - REMOVE the setTimeout wrapper
        $(document).on('mouseup', '[contenteditable="true"]', function (e) {
            if ($(e.target).is('a')) {
                return;
            }

            // ✅ SAVE IMMEDIATELY - NO DELAY
            const selection = window.getSelection();

            if (selection.rangeCount > 0) {
                savedSelection = selection.getRangeAt(0).cloneRange();
                updateTextStyleDropdown(this);

                //console.log('📍 Selection saved IMMEDIATELY on mouseup');
            }
        });

        // ✅ ALSO save selection when toolbar area is entered
        $(document).on('mouseenter', '.text-formatting-toolbar', function () {
            const selection = window.getSelection();
            if (selection.rangeCount > 0 && !selection.isCollapsed) {
                savedSelection = selection.getRangeAt(0).cloneRange();
                //console.log('📍 Selection saved on toolbar hover');
            }
        });

        // ✅ UPDATE: Modify the input event handler for contenteditable elements
        // ✅ UPDATE: Immediate pagination check + debounced save
        $(document).on('input', '[contenteditable="true"]', function () {
            const $element = $(this).closest('.doc-element');

            // ✅ Check pagination IMMEDIATELY (no delay)
            if ($element.data('type') === 'text') {
                handleTextPagination($element);
            }

            // ✅ Debounced save for undo/redo (keep this separate)
            pendingTypingState = true;
            clearTimeout(typingTimer);

            typingTimer = setTimeout(() => {
                saveState();
            }, 1500);
        });

        $(document).on('blur', '[contenteditable="true"]', function () {
            if (pendingTypingState) {
                clearTimeout(typingTimer);
                saveState();
            }
        });

        $('#addPageBtn').off('click').on('click', addNewPage);

        $('#btnSave').off('click').on('click', saveTemplate);
        $('#btnPublish').on('click', publishTemplate);

        $('#bgColor').on('change', function () {
            updateElementProperty();
            setTimeout(() => saveState(), 100);
        });

        $('#marginTop, #marginRight, #marginBottom, #marginLeft').on('input', debounce(function () {
            updateElementMargin();
            saveState();
        }, 500));

        $('#paddingTop, #paddingRight, #paddingBottom, #paddingLeft').on('input', debounce(function () {
            updateElementPadding();
            saveState();
        }, 500));

        //$(document).on('click', '.doc-element', function (e) {
        //    if (!$(e.target).closest('.element-toolbar-btn').length) {
        //        e.stopPropagation();
        //        selectElement(this);
        //    }
        //});

        // ✅ UPDATE: Delete button handler (find around line 850 and replace)
        $(document).on('click', '[data-action="delete"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');

            // ✅ NEW: Close date picker if deleting a date element
            if ($element.data('type') === 'date') {
                DatePicker.close();
            }

            $element.remove();
            $('#rightPanel').addClass('hidden');
            $('#textFormattingToolbar').removeClass('show');
            selectedElement = null;

            setTimeout(() => saveState(), 100);
        });

        // Around line 833
        $(document).off('click.duplicateElement').on('click.duplicateElement', '[data-action="duplicate"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            const clone = $element.clone();
            clone.attr('id', `element-${++elementCounter}`);
            clone.removeClass('selected');

            clone.find('[contenteditable="true"]').each(function () {
                this.contentEditable = 'true';
            });

            $element.after(clone);

            setTimeout(() => saveState(), 100);
        });

        // ✅ NEW: Table-specific action handlers
        $(document).on('click', '[data-action="add-row-above"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            addTableRow($element, 'above');
        });

        $(document).on('click', '[data-action="add-row-below"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            addTableRow($element, 'below');
        });

        $(document).on('click', '[data-action="add-column-left"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            addTableColumn($element, 'left');
        });

        $(document).on('click', '[data-action="add-column-right"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            addTableColumn($element, 'right');
        });

        $(document).on('click', '[data-action="delete-row"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            deleteTableRow($element);
        });

        $(document).on('click', '[data-action="delete-column"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            deleteTableColumn($element);
        });

        $(document).on('click', '[data-action="merge-cells"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            mergeTableCells($element);
        });

        $(document).on('click', '[data-action="split-cell"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            splitTableCell($element);
        });

        $(document).on('click', '[data-action="table-header"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            toggleTableHeader($element);
        });

        $(document).on('click', '[data-action="table-borders"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            toggleTableBorders($element);
        });

        $(document).on('click', '[data-action="table-bg-color"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            showTableColorPicker($element, 'background');
        });

        $(document).on('click', '[data-action="table-text-color"]', function (e) {
            e.stopPropagation();
            const $element = $(this).closest('.doc-element');
            showTableColorPicker($element, 'text');
        });

        // ✅ Prevent any form containing video URL from submitting
        $('#videoUrl').closest('form').on('submit.preventVideoForm', function (e) {
            e.preventDefault();
            e.stopPropagation();
            return false;
        });

        // ✅ Also prevent form submission globally for video-related forms
        $(document).on('submit.videoUrlForm', 'form', function (e) {
            if ($(this).find('#videoUrl').length > 0) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                return false;
            }
        });

        // Add these to initEventListeners function

        // ✅ Text field signer dropdown change
        // ✅ UPDATED: Text field signer dropdown change with status badges
        $(document).on('change', '#textFieldSigner', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

            const signerEmail = $(this).val();
            $(selectedElement).data('signer', signerEmail);

            // Get the recipient name from the selected option
            const selectedOption = $(this).find('option:selected');
            const recipientName = selectedOption.data('name') || selectedOption.text();

            // Update label with actual recipient name
            $(selectedElement).find('.textfield-label').text(recipientName);

            // ✅ NEW: Update status badges dynamically
            updateTextFieldStatusBadges(signerEmail);

            setTimeout(() => saveState(), 100);
        });

        // ✅ Text field placeholder change
        $(document).on('input', '#textFieldPlaceholder', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

            const placeholder = $(this).val();
            $(selectedElement).find('.textfield-placeholder').text(placeholder || 'Enter value');

            setTimeout(() => saveState(), 100);
        });

        // ✅ Text field required checkbox
        $(document).on('change', '#textFieldRequired', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

            const required = $(this).is(':checked');
            $(selectedElement).data('required', required);

            // Show/hide required badge
            if (required) {
                $(selectedElement).find('.required-badge').show();
            } else {
                $(selectedElement).find('.required-badge').hide();
            }

            setTimeout(() => saveState(), 100);
        });

        // ✅ Click handler for text-field element
        $(document).off('click.textFieldElement').on('click.textFieldElement', '.doc-element[data-type="text-field"]', function (e) {
            const $docElement = $(this);
            const $target = $(e.target);

            if ($target.closest('.element-toolbar-btn').length || $target.hasClass('resize-handle')) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();

            const wasSelected = $docElement.hasClass('selected');

            if (wasSelected) {
                $docElement.removeClass('selected');
                selectedElement = null;
                $('#rightPanel').addClass('hidden');
                $('#textFormattingToolbar').removeClass('show');
            } else {
                selectElement($docElement[0]);
            }

            return false;
        });
        // Add this with the other element-specific click handlers:
        $(document).off('click.dateElement').on('click.dateElement', '.doc-element[data-type="date"]', function (e) {
            const $docElement = $(this);
            const $target = $(e.target);

            if ($target.closest('.element-toolbar-btn').length || $target.hasClass('resize-handle')) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();

            const wasSelected = $docElement.hasClass('selected');

            if (wasSelected) {
                $docElement.removeClass('selected');
                selectedElement = null;
                $('#rightPanel').addClass('hidden');
                $('#textFormattingToolbar').removeClass('show');
            } else {
                selectElement($docElement[0]);
            }

            return false;
        });

        // ✅ ADD: Date properties event handlers in initEventListeners (around line 750)
        // Date signer dropdown change
        $(document).on('change', '#dateSigner', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'date') return;

            const signer = $(this).val();
            $(selectedElement).data('signer', signer);
            updateDateLabel(signer);

            setTimeout(() => saveState(), 100);
        });

        // Date placeholder change
        $(document).on('input', '#datePlaceholder', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'date') return;

            const placeholder = $(this).val();
            $(selectedElement).find('.date-placeholder').text(placeholder || 'Select date');

            setTimeout(() => saveState(), 100);
        });

        // Date format change
        $(document).on('change', '#dateFormat', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'date') return;

            const format = $(this).val();
            $(selectedElement).data('date-format', format);

            setTimeout(() => saveState(), 100);
        });

        // Available dates change
        $(document).on('change', '#availableDates', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'date') return;

            const availableDates = $(this).val();
            $(selectedElement).data('available-dates', availableDates);

            setTimeout(() => saveState(), 100);
        });

        // Date required checkbox
        $(document).on('change', '#dateRequired', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'date') return;

            const required = $(this).is(':checked');
            $(selectedElement).data('required', required);

            // Show/hide required badge
            if (required) {
                $(selectedElement).find('.required-badge').show();
            } else {
                $(selectedElement).find('.required-badge').hide();
            }

            setTimeout(() => saveState(), 100);
        });

        // ✅ UPDATE: Add click handler to open date picker when date field is clicked (add to initEventListeners)
        $(document).off('click.openDatePicker').on('click.openDatePicker', '.date-field', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const $element = $(this).closest('.doc-element[data-type="date"]');

            if ($element.length) {
                //console.log('📅 Opening date picker for element');
                DatePicker.open($element[0]);
            }
        });

        // ✅ Initials signer dropdown change
        $(document).on('change', '#initialsSigner', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'initials') return;

            const signer = $(this).val();
            $(selectedElement).data('signer', signer);
            updateInitialsLabel(signer);

            setTimeout(() => saveState(), 100);
        });

        // ✅ Initials placeholder change
        $(document).on('input', '#initialsPlaceholder', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'initials') return;

            const placeholder = $(this).val();
            $(selectedElement).find('.initials-placeholder').text(placeholder || 'Initials');

            setTimeout(() => saveState(), 100);
        });

        // ✅ Initials required checkbox
        $(document).on('change', '#initialsRequired', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'initials') return;

            const required = $(this).is(':checked');
            $(selectedElement).data('required', required);

            // Show/hide required badge
            if (required) {
                $(selectedElement).find('.required-badge').show();
            } else {
                $(selectedElement).find('.required-badge').hide();
            }

            setTimeout(() => saveState(), 100);
        });

        // ✅ Click handler for initials element
        $(document).off('click.initialsElement').on('click.initialsElement', '.doc-element[data-type="initials"]', function (e) {
            const $docElement = $(this);
            const $target = $(e.target);

            if ($target.closest('.element-toolbar-btn').length || $target.hasClass('resize-handle')) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();

            const wasSelected = $docElement.hasClass('selected');

            if (wasSelected) {
                $docElement.removeClass('selected');
                selectedElement = null;
                $('#rightPanel').addClass('hidden');
                $('#textFormattingToolbar').removeClass('show');
            } else {
                selectElement($docElement[0]);
            }

            return false;
        });

        // ✅ Checkbox signer dropdown change
        $(document).on('change', '#checkboxSigner', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'checkbox') return;

            const signer = $(this).val();
            $(selectedElement).data('signer', signer);

            setTimeout(() => saveState(), 100);
        });

        // ✅ Checkbox required checkbox
        $(document).on('change', '#checkboxRequired', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'checkbox') return;

            const required = $(this).is(':checked');
            $(selectedElement).data('required', required);

            setTimeout(() => saveState(), 100);
        });

        // ✅ Checkbox pre-checked checkbox
        $(document).on('change', '#checkboxPreChecked', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'checkbox') return;

            const preChecked = $(this).is(':checked');
            $(selectedElement).data('pre-checked', preChecked);

            // Update visual state
            const $icon = $(selectedElement).find('.checkbox-icon');
            if (preChecked) {
                $icon.show();
            } else {
                $icon.hide();
            }

            setTimeout(() => saveState(), 100);
        });

        // ✅ Click handler for checkbox element - toggle check state
        $(document).off('click.checkboxField').on('click.checkboxField', '.checkbox-field', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const $element = $(this).closest('.doc-element[data-type="checkbox"]');
            const $icon = $(this).find('.checkbox-icon');

            // Toggle check state
            if ($icon.is(':visible')) {
                $icon.hide();
                $element.data('pre-checked', false);
            } else {
                $icon.show();
                $element.data('pre-checked', true);
            }

            // Update properties panel if open
            if ($element.hasClass('selected')) {
                $('#checkboxPreChecked').prop('checked', $element.data('pre-checked'));
            }

            setTimeout(() => saveState(), 100);
        });

        // ✅ Click handler for checkbox element - select/deselect
        $(document).off('click.checkboxElement').on('click.checkboxElement', '.doc-element[data-type="checkbox"]', function (e) {
            const $docElement = $(this);
            const $target = $(e.target);

            if ($target.closest('.element-toolbar-btn').length || $target.hasClass('resize-handle')) {
                return;
            }

            // If clicking on the checkbox field itself, don't handle selection here
            if ($target.closest('.checkbox-field').length) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();

            const wasSelected = $docElement.hasClass('selected');

            if (wasSelected) {
                $docElement.removeClass('selected');
                selectedElement = null;
                $('#rightPanel').addClass('hidden');
                $('#textFormattingToolbar').removeClass('show');
            } else {
                selectElement($docElement[0]);
            }

            return false;
        });
    };

    // Add this function after the initEventListeners function

    // Show delete page confirmation modal
    function showDeletePageConfirmation(pageId) {
        const $page = $(`#${pageId}`);
        const pageNumber = $page.data('page');
        const elementCount = $page.find('.doc-element').length;

        const modalHtml = `
        <div id="deletePageModal" class="modal" style="display: flex; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.5); z-index: 10000; align-items: center; justify-content: center;">
            <div class="modal-content" style="max-width: 500px; background: white; border-radius: 8px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
                <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; padding: 20px; border-bottom: 1px solid #e5e7eb;">
                    <h3 style="margin: 0; font-size: 18px; font-weight: 600; color: #111827;">Delete Page</h3>
                    <button class="btn-close-delete-page-modal" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #6b7280;">&times;</button>
                </div>
                <div class="modal-body" style="padding: 20px;">
                    <p style="margin: 0 0 20px 0; color: #374151;">
                        Are you sure you want to delete <strong>Page ${pageNumber}</strong>?
                        ${elementCount > 0 ? `<br><br>This page contains <strong>${elementCount} element${elementCount > 1 ? 's' : ''}</strong> that will also be deleted.` : ''}
                        <br><br>This action cannot be undone.
                    </p>
                    <div style="display: flex; justify-content: flex-end; gap: 10px;">
                        <button class="btn-cancel-delete-page" style="padding: 10px 20px; background: #f3f4f6; color: #374151; border: none; border-radius: 6px; cursor: pointer; font-size: 14px;">Cancel</button>
                        <button class="btn-confirm-delete-page" data-page-id="${pageId}" style="padding: 10px 20px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 14px;">Delete Page</button>
                    </div>
                </div>
            </div>
        </div>
    `;

        // Remove any existing modal
        $('#deletePageModal').remove();

        // Append new modal to body
        $('body').append(modalHtml);

        // Close modal handlers
        $(document).off('click.closeDeletePageModal').on('click.closeDeletePageModal', '.btn-close-delete-page-modal, .btn-cancel-delete-page', function () {
            $('#deletePageModal').fadeOut(200, function () {
                $(this).remove();
            });
        });

        // Confirm delete handler
        $(document).off('click.confirmDeletePage').on('click.confirmDeletePage', '.btn-confirm-delete-page', function () {
            const pageToDelete = $(this).data('page-id');

            // Close modal
            $('#deletePageModal').fadeOut(200, function () {
                $(this).remove();
            });

            // Delete the page
            deletePage(pageToDelete);
        });

        // Close on background click
        $(document).off('click.deletePageModalOverlay').on('click.deletePageModalOverlay', '#deletePageModal', function (e) {
            if ($(e.target).is('#deletePageModal')) {
                $(this).fadeOut(200, function () {
                    $(this).remove();
                });
            }
        });
    }

    // Around line 2053 - Update the checkAndAddPageBreaks function
    const checkAndAddPageBreaks = ($element) => {
        const $page = $element.closest('.page-container');
        if (!$page.length) {
            console.error('❌ checkAndAddPageBreaks: No page container found');
            return;
        }

        console.log('🔥 checkAndAddPageBreaks CALLED');

        // Remove existing page breaks first
        $page.find('.page-break-separator').remove();

        const $contentDiv = $element.find('.element-content');
        if (!$contentDiv.length) return;

        const elementOffsetTop = $element.position().top;
        const $textElements = $contentDiv.find('h1, h2, h3, h4, h5, h6, p, div').filter(function () {
            return $(this).text().trim().length > 0 || $(this).children().length > 0;
        });

        if ($textElements.length === 0) return;

        let currentHeight = elementOffsetTop;
        const pageBreaksAdded = new Set();
        const startFromIndex = Math.min(2, $textElements.length - 1);

        // Calculate height of skipped elements
        for (let i = 0; i < startFromIndex; i++) {
            currentHeight += $textElements.eq(i).outerHeight(true);
        }

        // Iterate through remaining text elements
        $textElements.each(function (index) {
            if (index < startFromIndex) return;

            const $textEl = $(this);
            const elHeight = $textEl.outerHeight(true);
            const elementBottom = currentHeight + elHeight;
            const pageNumber = Math.floor(currentHeight / AVAILABLE_HEIGHT);
            const nextPageStart = (pageNumber + 1) * AVAILABLE_HEIGHT;

            // Add page break if element crosses a page boundary
            if (elementBottom > nextPageStart && currentHeight < nextPageStart) {
                const breakKey = `${pageNumber}-${nextPageStart}`;

                if (!pageBreaksAdded.has(breakKey)) {
                    // ✅ Create separator with minimal inline styles
                    const separator = `
                    <div class="page-break-separator" data-page-break="true" 
                         style="top: ${nextPageStart - 15}px !important;">
                    </div>
                `;

                    console.log('✅ INSERTING SEPARATOR at', nextPageStart, 'px');
                    $page.append(separator);
                    pageBreaksAdded.add(breakKey);
                }
            }

            currentHeight += elHeight;
        });

        // Adjust page container height
        const totalHeight = $page[0].scrollHeight;
        if (totalHeight > A4_HEIGHT_PX) {
            $page.css('min-height', totalHeight + 'px');
        }

        // Verification
        console.log('🔍 VERIFICATION: Found', $page.find('.page-break-separator').length, 'separators in DOM');
    };

    // Add this function after the showDeletePageConfirmation function

    // Delete a page and all its content
    const deletePage = (pageId) => {
        const $page = $(`#${pageId}`);
        const pageNumber = $page.data('page');

        if ($('.page-container').length <= 1) {
            if (typeof toastr !== 'undefined') {
                toastr.warning('Cannot delete the last page');
            } else {
                alert('Cannot delete the last page');
            }
            return;
        }

        //console.log('🗑️ Deleting page:', pageId);

        $page.remove();

        $('.page-container').each(function (index) {
            const newPageNumber = index + 1;
            const newPageId = `page-${newPageNumber}`;

            $(this).data('page', newPageNumber);
            $(this).attr('id', newPageId);

            const $menuBtn = $(this).find('.page-menu-btn');
            const $dropdownMenu = $(this).find('.page-dropdown-menu');
            const $deleteOption = $(this).find('.page-delete-option');

            if ($menuBtn.length) {
                $menuBtn.attr('data-page-id', newPageId);
                $menuBtn.data('page-id', newPageId);
            }

            if ($dropdownMenu.length) {
                $dropdownMenu.attr('data-page-id', newPageId);
                $dropdownMenu.data('page-id', newPageId);
            }

            if ($deleteOption.length) {
                $deleteOption.attr('data-page-id', newPageId);
                $deleteOption.data('page-id', newPageId);
            }
        });

        reinitializePageMenuHandlers();

        if (typeof toastr !== 'undefined') {
            toastr.success('Page deleted successfully');
        }

        // ✅ CRITICAL: Save state after page deletion
        setTimeout(() => saveState(), 100);

        //console.log('✅ Page deleted and state saved');
    };

    // ✅ NEW: Function to reinitialize page menu event handlers
    const reinitializePageMenuHandlers = () => {
        //console.log('🔄 Reinitializing page menu handlers...');

        // Remove ALL existing handlers first to prevent duplicates
        $(document).off('click.pageMenuBtn');
        $(document).off('click.pageDeleteOption');
        $(document).off('click.closePageDropdown');
        $(document).off('mouseenter.pageMenuBtn');
        $(document).off('mouseleave.pageMenuBtn');
        $(document).off('mouseenter.pageDeleteOption');
        $(document).off('mouseleave.pageDeleteOption');

        // Re-attach handlers
        $(document).on('click.pageMenuBtn', '.page-menu-btn', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const pageId = $(this).data('page-id');
            //console.log('📋 Menu clicked for:', pageId, '(after reattach)');

            const $menu = $(`.page-dropdown-menu[data-page-id="${pageId}"]`);

            // Close all other menus
            $('.page-dropdown-menu').not($menu).hide();

            // Toggle this menu
            $menu.toggle();
        });

        $(document).on('click.pageDeleteOption', '.page-delete-option', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const pageId = $(this).data('page-id');
            //console.log('🗑️ Delete clicked for:', pageId, '(after reattach)');

            // Hide the menu
            $('.page-dropdown-menu').hide();

            // Show confirmation modal
            if (pageId) {
                showDeletePageConfirmation(pageId);
            }
        });

        $(document).on('click.closePageDropdown', function (e) {
            if (!$(e.target).closest('.page-menu-container').length) {
                $('.page-dropdown-menu').hide();
            }
        });

        // Hover effects
        $(document).on('mouseenter.pageMenuBtn', '.page-menu-btn', function () {
            $(this).css('background', '#f3f4f6');
        });

        $(document).on('mouseleave.pageMenuBtn', '.page-menu-btn', function () {
            $(this).css('background', 'white');
        });

        $(document).on('mouseenter.pageDeleteOption', '.page-delete-option', function () {
            $(this).css('background', '#fef2f2');
        });

        $(document).on('mouseleave.pageDeleteOption', '.page-delete-option', function () {
            $(this).css('background', 'transparent');
        });

        //console.log('✅ Page menu handlers reinitialized');
    };

    // Add this function after the deletePage function (around line 2750)

    // ✅ NEW: Add menu to existing pages
    const addMenuToExistingPages = () => {
        $('.page-container').each(function () {
            const $page = $(this);
            const pageId = $page.attr('id');

            // Skip if menu already exists
            if ($page.find('.page-menu-container').length > 0) {
                return;
            }

            // ✅ OPTIONAL: Don't add menu to first page (remove this if-block if you want menu on ALL pages)
            if ($page.data('page') === 1) {
                return;
            }

            const menuHtml = `
            <div class="page-menu-container" style="position: absolute; top: 10px; right: 10px; z-index: 100;">
                <button class="page-menu-btn" 
                        data-page-id="${pageId}"
                        title="Page options"
                        style="background: white; border: 1px solid #d1d5db; color: #374151; 
                               cursor: pointer; padding: 6px 10px; border-radius: 6px;
                               display: flex; align-items: center; justify-content: center;
                               transition: all 0.2s; font-size: 18px; font-weight: bold;
                               box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);">
                    ⋮
                </button>
                <div class="page-dropdown-menu" 
                     data-page-id="${pageId}"
                     style="display: none; position: absolute; right: 0; top: 100%;
                            background: white; border: 1px solid #e5e7eb; border-radius: 6px;
                            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15); z-index: 1000;
                            min-width: 150px; margin-top: 4px;">
                    <button class="page-delete-option" 
                            data-page-id="${pageId}"
                            style="width: 100%; padding: 10px 16px; border: none; background: transparent;
                                   text-align: left; cursor: pointer; color: #ef4444; font-size: 14px;
                                   transition: background 0.2s; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-trash-alt" style="width: 16px;"></i>
                        Delete Page
                    </button>
                </div>
            </div>
        `;

            $page.append(menuHtml);
        });

        //console.log('✅ Menus added to existing pages');
    };

    // ✅ UPDATED: Handle text pagination with visual breaks (replace existing function)
// ✅ TEMPORARY DEBUG VERSION
    // ✅ FIXED: Instant page break checking (NO DELAY)
    const handleTextPagination = ($element) => {
        if (!$element || !$element.length) {
            console.error('❌ handleTextPagination: No element provided');
            return;
        }

        console.log('🔥 handleTextPagination CALLED for element:', $element.attr('id'));
        console.log('🔥 Element height:', $element.outerHeight(true));

        // ✅ REMOVED setTimeout - check immediately
        checkAndAddPageBreaks($element);
    };

    // ✅ ADD: Function to split text content intelligently
    const splitTextElement = ($element, availableSpace) => {
        const $content = $element.find('.element-content');
        const $editableElements = $content.find('[contenteditable="true"]');

        let remainingContent = '';
        let overflowContent = '';
        let currentHeight = 0;
        let splitOccurred = false;

        $editableElements.each(function () {
            const $editable = $(this);
            const tagName = this.tagName.toLowerCase();
            const text = $editable.html();
            const elementHeight = $editable.outerHeight(true);

            if (!splitOccurred && currentHeight + elementHeight > availableSpace) {
                // This element needs to be split
                splitOccurred = true;

                // Try to split at word boundaries
                const words = text.split(' ');
                let tempContent = '';
                let splitIndex = 0;

                // Create temporary element to measure height
                const $temp = $editable.clone();
                $temp.css({
                    'position': 'absolute',
                    'visibility': 'hidden',
                    'width': $editable.width() + 'px'
                });
                $('body').append($temp);

                for (let i = 0; i < words.length; i++) {
                    $temp.html(tempContent + words[i] + ' ');
                    if ($temp.outerHeight(true) + currentHeight > availableSpace) {
                        splitIndex = i;
                        break;
                    }
                    tempContent += words[i] + ' ';
                }

                $temp.remove();

                // Create remaining and overflow content
                const remainingWords = words.slice(0, splitIndex).join(' ');
                const overflowWords = words.slice(splitIndex).join(' ');

                if (remainingWords) {
                    remainingContent += `<${tagName} contenteditable="true" style="${$editable.attr('style')}">${remainingWords}</${tagName}>`;
                }

                if (overflowWords) {
                    overflowContent += `<${tagName} contenteditable="true" style="${$editable.attr('style')}">${overflowWords}</${tagName}>`;
                }
            } else if (splitOccurred) {
                // All subsequent elements go to overflow
                overflowContent += this.outerHTML;
            } else {
                // Element fits on current page
                remainingContent += this.outerHTML;
                currentHeight += elementHeight;
            }
        });

        return {
            overflow: splitOccurred,
            remainingContent: remainingContent,
            overflowContent: overflowContent
        };
    };

    // ✅ NEW: Table manipulation functions
    const addTableRow = ($element, position) => {
        const $table = $element.find('table');
        const $tbody = $table.find('tbody');
        const columnCount = $table.find('thead tr th').length;

        const newRow = $('<tr></tr>');
        for (let i = 0; i < columnCount; i++) {
            newRow.append('<td contenteditable="true" style="padding: 10px; border: 1px solid #d1d5db;">New Cell</td>');
        }

        if (position === 'above') {
            $tbody.prepend(newRow);
        } else {
            $tbody.append(newRow);
        }

        setTimeout(() => saveState(), 100);
    };

    const addTableColumn = ($element, position) => {
        const $table = $element.find('table');

        // Add to header
        const $headerRow = $table.find('thead tr');
        if (position === 'left') {
            $headerRow.prepend('<th style="padding: 10px; border: 1px solid #d1d5db; text-align: left;">New Header</th>');
        } else {
            $headerRow.append('<th style="padding: 10px; border: 1px solid #d1d5db; text-align: left;">New Header</th>');
        }

        // Add to body rows
        $table.find('tbody tr').each(function () {
            if (position === 'left') {
                $(this).prepend('<td contenteditable="true" style="padding: 10px; border: 1px solid #d1d5db;">New Cell</td>');
            } else {
                $(this).append('<td contenteditable="true" style="padding: 10px; border: 1px solid #d1d5db;">New Cell</td>');
            }
        });

        setTimeout(() => saveState(), 100);
    };

    const deleteTableRow = ($element) => {
        const $table = $element.find('table tbody');
        const $rows = $table.find('tr');

        if ($rows.length > 1) {
            $rows.last().remove();
        } else {
            alert('Cannot delete the last row');
        }

        setTimeout(() => saveState(), 100);
    };

    const deleteTableColumn = ($element) => {
        const $table = $element.find('table');
        const columnCount = $table.find('thead tr th').length;

        if (columnCount > 1) {
            // Remove from header
            $table.find('thead tr th:last').remove();

            // Remove from body
            $table.find('tbody tr').each(function () {
                $(this).find('td:last').remove();
            });
        } else {
            alert('Cannot delete the last column');
        }

        setTimeout(() => saveState(), 100);
    };

    // ✅ NEW: Enable table cell selection mode
    const enableTableCellSelection = ($element) => {
        const $table = $element.find('table');

        // Attach cell selection handler
        $table.find('td, th').off('click.cellselect').on('click.cellselect', function (e) {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                e.stopPropagation();
                $(this).toggleClass('cell-selected');

                // Add visual feedback
                if ($(this).hasClass('cell-selected')) {
                    $(this).css('background-color', '#dbeafe');
                } else {
                    $(this).css('background-color', '');
                }
            }
        });
    };

    // ✅ NEW: Disable table cell selection mode and clear selections
    const disableTableCellSelection = ($element) => {
        const $table = $element.find('table');

        // Remove cell selection handler
        $table.find('td, th').off('click.cellselect');

        // Clear all selections
        $table.find('td, th').removeClass('cell-selected').css('background-color', '');
    };

    const mergeTableCells = ($element) => {
        const $table = $element.find('table');

        // Get all selected cells
        const selectedCells = [];
        $table.find('td, th').each(function () {
            if ($(this).hasClass('cell-selected')) {
                selectedCells.push(this);
            }
        });

        // If no cells are marked as selected, show instructions
        if (selectedCells.length === 0) {
            alert('Please select multiple cells to merge. Click on cells while holding Ctrl to select them.');
            return;
        }

        if (selectedCells.length < 2) {
            alert('Please select at least 2 cells to merge');
            return;
        }

        // Get the bounds of selected cells
        let minRow = Infinity, maxRow = -1, minCol = Infinity, maxCol = -1;
        const cellPositions = [];

        selectedCells.forEach(cell => {
            const $cell = $(cell);
            const $row = $cell.closest('tr');
            const rowIndex = $row.index();
            const colIndex = $cell.index();

            cellPositions.push({ cell, rowIndex, colIndex });

            minRow = Math.min(minRow, rowIndex);
            maxRow = Math.max(maxRow, rowIndex);
            minCol = Math.min(minCol, colIndex);
            maxCol = Math.max(maxCol, colIndex);
        });

        // Calculate colspan and rowspan
        const colspan = maxCol - minCol + 1;
        const rowspan = maxRow - minRow + 1;

        // Verify selection is rectangular
        if (selectedCells.length !== colspan * rowspan) {
            alert('Please select a rectangular area of cells to merge');
            return;
        }

        // Combine content from all cells
        let combinedContent = '';
        cellPositions
            .sort((a, b) => a.rowIndex - b.rowIndex || a.colIndex - b.colIndex)
            .forEach(({ cell }) => {
                const content = $(cell).html().trim();
                if (content && content !== 'New Cell' && content !== 'Data 1' && content !== 'Data 2' && content !== 'Data 3') {
                    if (combinedContent) combinedContent += ' ';
                    combinedContent += content;
                }
            });

        if (!combinedContent) {
            combinedContent = 'Merged Cell';
        }

        // Get the first cell (top-left)
        const firstCell = cellPositions.find(cp => cp.rowIndex === minRow && cp.colIndex === minCol).cell;
        const $firstCell = $(firstCell);

        // Set colspan and rowspan
        if (colspan > 1) $firstCell.attr('colspan', colspan);
        if (rowspan > 1) $firstCell.attr('rowspan', rowspan);

        // Set the combined content
        $firstCell.html(combinedContent);
        $firstCell.removeClass('cell-selected').css('background-color', '');

        // Remove other cells
        cellPositions.forEach(({ cell, rowIndex, colIndex }) => {
            if (rowIndex !== minRow || colIndex !== minCol) {
                $(cell).remove();
            }
        });

        setTimeout(() => saveState(), 100);
    };

    const splitTableCell = ($element) => {
        const $table = $element.find('table');

        // Find a cell with colspan or rowspan
        let $targetCell = null;

        // Check for selected cell
        $table.find('td[colspan], td[rowspan], th[colspan], th[rowspan]').each(function () {
            if ($(this).hasClass('cell-selected')) {
                $targetCell = $(this);
                return false;
            }
        });

        // If no selected cell, find first merged cell
        if (!$targetCell) {
            $targetCell = $table.find('td[colspan], td[rowspan], th[colspan], th[rowspan]').first();
        }

        if (!$targetCell || $targetCell.length === 0) {
            alert('No merged cells found to split. Please select a merged cell first.');
            return;
        }

        const colspan = parseInt($targetCell.attr('colspan')) || 1;
        const rowspan = parseInt($targetCell.attr('rowspan')) || 1;

        if (colspan === 1 && rowspan === 1) {
            alert('This cell is not merged');
            return;
        }

        const $row = $targetCell.closest('tr');
        const rowIndex = $row.index();
        const colIndex = $targetCell.index();
        const originalContent = $targetCell.html();
        const cellStyle = $targetCell.attr('style') || 'padding: 10px; border: 1px solid #d1d5db;';

        // Remove colspan and rowspan
        $targetCell.removeAttr('colspan').removeAttr('rowspan');
        $targetCell.removeClass('cell-selected').css('background-color', '');

        // Add cells horizontally (for colspan)
        for (let i = 1; i < colspan; i++) {
            const newCell = $('<td contenteditable="true" style="' + cellStyle + '">Split Cell</td>');
            $targetCell.after(newCell);
        }

        // Add cells vertically (for rowspan)
        if (rowspan > 1) {
            const $tbody = $table.find('tbody');
            const $allRows = $tbody.find('tr');

            for (let i = 1; i < rowspan; i++) {
                const $currentRow = $allRows.eq(rowIndex + i);

                if ($currentRow.length) {
                    // Find the correct position to insert
                    const $cellsInRow = $currentRow.find('td, th');

                    if (colIndex === 0) {
                        $currentRow.prepend('<td contenteditable="true" style="' + cellStyle + '">Split Cell</td>');
                    } else if (colIndex >= $cellsInRow.length) {
                        $currentRow.append('<td contenteditable="true" style="' + cellStyle + '">Split Cell</td>');
                    } else {
                        $cellsInRow.eq(colIndex).before('<td contenteditable="true" style="' + cellStyle + '">Split Cell</td>');
                    }

                    // Add remaining cells for colspan
                    for (let j = 1; j < colspan; j++) {
                        $currentRow.find('td, th').eq(colIndex + j).after('<td contenteditable="true" style="' + cellStyle + '">Split Cell</td>');
                    }
                }
            }
        }

        setTimeout(() => saveState(), 100);
    };

    const toggleTableHeader = ($element) => {
        const $table = $element.find('table');
        const $thead = $table.find('thead');

        if ($thead.length && $thead.is(':visible')) {
            $thead.hide();
        } else if ($thead.length) {
            $thead.show();
        }

        setTimeout(() => saveState(), 100);
    };

    const toggleTableBorders = ($element) => {
        const $table = $element.find('table');
        const $cells = $table.find('th, td');

        // Check if borders are currently visible by checking the first cell
        const firstCell = $cells.first();
        const currentBorderStyle = firstCell.css('border-style');
        const currentBorderWidth = firstCell.css('border-width');

        // If border is 'none' or width is '0px', show borders; otherwise hide them
        const hasBorders = currentBorderStyle !== 'none' &&
            currentBorderWidth !== '0px' &&
            parseFloat(currentBorderWidth) > 0;

        if (hasBorders) {
            // Remove borders
            $cells.css({
                'border': 'none',
                'border-style': 'none',
                'border-width': '0'
            });
        } else {
            // Add borders
            $cells.css({
                'border': '1px solid #d1d5db',
                'border-style': 'solid',
                'border-width': '1px',
                'border-color': '#d1d5db'
            });
        }

        setTimeout(() => saveState(), 100);
    };

    const showTableColorPicker = ($element, type) => {
        // Create a modal with color picker
        const modalHtml = `
            <div id="tableColorPickerModal" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 10000;">
                <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); min-width: 300px;">
                    <h3 style="margin: 0 0 15px 0; font-size: 18px; color: #111827;">Select ${type === 'background' ? 'Background' : 'Text'} Color</h3>
                    
                    <div style="margin-bottom: 15px;">
                        <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">Choose a color:</label>
                        <input type="color" id="tableColorPicker" value="#ffffff" style="width: 100%; height: 50px; border: 1px solid #d1d5db; border-radius: 6px; cursor: pointer;">
                    </div>
                    
                    <div style="margin-bottom: 15px;">
                        <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">Or enter hex code:</label>
                        <input type="text" id="tableColorInput" value="#ffffff" placeholder="#ffffff" style="width: 100%; padding: 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px;">
                    </div>
                    
                    <div style="display: flex; gap: 10px; justify-content: flex-end;">
                        <button id="tableColorCancel" style="padding: 8px 16px; background: #6b7280; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 14px;">Cancel</button>
                        <button id="tableColorOk" style="padding: 8px 16px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 14px;">OK</button>
                    </div>
                </div>
            </div>
        `;

        $('body').append(modalHtml);

        const $modal = $('#tableColorPickerModal');
        const $colorPicker = $('#tableColorPicker');
        const $colorInput = $('#tableColorInput');
        const $table = $element.find('table');

        // Get current color
        let currentColor = '#ffffff';
        if (type === 'background') {
            currentColor = $table.find('td').first().css('background-color');
        } else {
            currentColor = $table.find('td').first().css('color');
        }

        // Convert rgb to hex if needed
        if (currentColor && currentColor.startsWith('rgb')) {
            currentColor = rgbToHex(currentColor);
        }

        $colorPicker.val(currentColor);
        $colorInput.val(currentColor);

        // Sync color picker with text input
        $colorPicker.on('input', function () {
            $colorInput.val($(this).val());
        });

        // Sync text input with color picker
        $colorInput.on('input', function () {
            const value = $(this).val();
            if (/^#[0-9A-F]{6}$/i.test(value)) {
                $colorPicker.val(value);
            }
        });

        // OK button
        $('#tableColorOk').on('click', function () {
            const selectedColor = $colorPicker.val();

            if (type === 'background') {
                $table.find('td').css('background-color', selectedColor);
            } else {
                $table.find('td').css('color', selectedColor);
            }

            $modal.remove();
            setTimeout(() => saveState(), 100);
        });

        // Cancel button
        $('#tableColorCancel').on('click', function () {
            $modal.remove();
        });

        // Close on background click
        $modal.on('click', function (e) {
            if ($(e.target).is('#tableColorPickerModal')) {
                $modal.remove();
            }
        });
    };

    const debounce = (func, wait) => {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    };

    const openLinkModal = () => {
        const selection = window.getSelection();

        if (selection.rangeCount > 0) {
            savedSelection = selection.getRangeAt(0).cloneRange();
        }

        let linkElement = currentLinkElement;

        if (!linkElement && selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            const container = range.commonAncestorContainer;

            if (container.nodeType === 3) {
                linkElement = $(container.parentElement).closest('a')[0];
            } else {
                linkElement = $(container).closest('a')[0];
            }
        }

        if (linkElement) {
            currentLinkElement = linkElement;
            $('#linkUrl').val($(linkElement).attr('href') || '');
            $('#linkText').val($(linkElement).text() || '');
            const target = $(linkElement).attr('target');
            $('#linkAction').val(target === '_blank' ? 'blank' : 'self');
            $('#removeLinkBtn').show();
        } else {
            currentLinkElement = null;
            const selectedText = selection.toString();
            $('#linkUrl').val('http://');
            $('#linkText').val(selectedText || '');
            $('#linkAction').val('blank');
            $('#removeLinkBtn').hide();
        }

        $('#linkModal').addClass('show');
    };

    // ✅ NEW: Add print functionality
    // ✅ UPDATED: Print with proper page breaks
    const printDocument = () => {
        console.log('🖨️ Printing document with page breaks...');

        // Add print-ready class to body
        $('body').addClass('printing');

        // Trigger browser print
        window.print();

        // Remove class after print dialog closes
        setTimeout(() => {
            $('body').removeClass('printing');
        }, 1000);
    };

    // ✅ ADD: Print button handler (add this to initEventListeners)
    $('#btnPrint').on('click', function (e) {
        e.preventDefault();
        printDocument();
    });

    const closeLinkModal = () => {
        $('#linkModal').removeClass('show');
        $('#linkUrl').val('');
        $('#linkText').val('');
        $('#linkAction').val('self');
        currentLinkElement = null;
    };

    const saveLinkFromModal = () => {
        const url = $('#linkUrl').val().trim();
        const text = $('#linkText').val().trim();
        const action = $('#linkAction').val();

        if (!url) {
            alert('Please enter a URL');
            return;
        }

        if (!text) {
            alert('Please enter text to display');
            return;
        }

        const target = action === 'blank' ? '_blank' : '_self';

        if (savedSelection) {
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(savedSelection);
        }

        if (currentLinkElement) {
            $(currentLinkElement).attr('href', url);
            $(currentLinkElement).attr('target', target);
            $(currentLinkElement).text(text);
            $(currentLinkElement).attr('title', 'Ctrl+Click to open link');
        } else {
            const selection = window.getSelection();

            if (selection.rangeCount > 0) {
                const range = selection.getRangeAt(0);

                range.deleteContents();

                const link = document.createElement('a');
                link.href = url;
                link.target = target;
                link.textContent = text;
                link.style.color = '#3b82f6';
                link.style.textDecoration = 'underline';
                link.style.cursor = 'pointer';
                link.title = 'Ctrl+Click to open link';

                range.insertNode(link);

                range.setStartAfter(link);
                range.setEndAfter(link);
                selection.removeAllRanges();
                selection.addRange(range);
            }
        }

        closeLinkModal();

        setTimeout(() => saveState(), 100);
    };

    const removeLinkFromModal = () => {
        if (currentLinkElement) {
            const text = $(currentLinkElement).text();
            const textNode = document.createTextNode(text);
            $(currentLinkElement).replaceWith(textNode);

            setTimeout(() => saveState(), 100);
        }
        closeLinkModal();
    };

    const applyLineSpacing = (lineHeight) => {
        if (!selectedElement) return;

        const selection = window.getSelection();

        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            // ✅ FIX: Apply line-height to all block elements in selection
            const range = selection.getRangeAt(0);
            const container = range.commonAncestorContainer;

            // Get the parent element if container is a text node
            const parentElement = container.nodeType === 3 ? container.parentElement : container;

            // Find all block-level elements in the selection
            const $parent = $(parentElement).closest('.element-content');
            const $blockElements = $parent.find('h1, h2, h3, h4, h5, h6, p, div').filter(function () {
                // Check if this element intersects with the selection
                const elementRange = document.createRange();
                elementRange.selectNode(this);

                return range.compareBoundaryPoints(Range.START_TO_END, elementRange) > 0 &&
                    range.compareBoundaryPoints(Range.END_TO_START, elementRange) < 0;
            });

            // Apply line-height to each block element
            $blockElements.each(function () {
                $(this).css('line-height', lineHeight);
            });

            // Save the selection
            if (selection.rangeCount > 0) {
                savedSelection = selection.getRangeAt(0).cloneRange();
            }
        } else {
            // No selection - apply to focused element
            const focusedElement = document.activeElement;
            if (focusedElement && $(focusedElement).attr('contenteditable') === 'true') {
                $(focusedElement).css('line-height', lineHeight);
            }
        }
    };

    const applyTextColor = (color) => {
        if (!selectedElement) return;

        const selection = window.getSelection();

        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            document.execCommand('foreColor', false, color);
        } else {
            const focusedElement = document.activeElement;
            if (focusedElement && $(focusedElement).attr('contenteditable') === 'true') {
                $(focusedElement).css('color', color);
            }
        }
    };

    const handleAlignment = (command) => {
        if (!selectedElement) return;

        const selection = window.getSelection();

        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            const range = selection.getRangeAt(0);

            const alignmentMap = {
                'justifyLeft': 'left',
                'justifyCenter': 'center',
                'justifyRight': 'right',
                'justifyFull': 'justify'
            };

            const textAlign = alignmentMap[command];

            const selectedContent = range.extractContents();

            const span = document.createElement('span');
            span.style.display = 'inline-block';
            span.style.textAlign = textAlign;
            span.style.width = '100%';
            span.appendChild(selectedContent);

            range.insertNode(span);

            selection.removeAllRanges();
            const newRange = document.createRange();
            newRange.selectNodeContents(span);
            selection.addRange(newRange);
        } else {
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

    const toggleSidebar = (side) => {
        if (side === 'left') {
            $('#leftSidebar').toggleClass('hidden');
            $('#rightPanel').addClass('hidden');
        }
    };

    const initDragAndDrop = () => {
        const elementItems = document.querySelectorAll('.element-item');
        const pageContainer = document.querySelector('.page-container');

        elementItems.forEach(item => {
            item.addEventListener('dragstart', handleDragStart);
            item.addEventListener('dragend', handleDragEnd);
        });

        pageContainer.addEventListener('dragover', handleDragOver);
        pageContainer.addEventListener('drop', handleDrop);
    };

    // Add this after the initDragAndDrop function (around line 1296)

    // ✅ NEW: Initialize element reordering functionality
    // Update the initElementReordering function (around line 1350)
    const initElementReordering = () => {
        //console.log('🔄 Initializing element reordering...');

        // ✅ IMPROVED: Handle drag start with better event handling
        $(document).on('mousedown', '.element-drag-handle', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const $handle = $(this);
            const $element = $handle.closest('.doc-element');

            // Don't reorder signature, text-field, date, initials, checkbox (they have absolute positioning)
            const elementType = $element.data('type');
            if (['signature', 'text-field', 'date', 'initials', 'checkbox'].includes(elementType)) {
                //console.log('⚠️ This element type uses absolute positioning and cannot be reordered');
                return;
            }

            // ✅ IMPORTANT: Select element first if not already selected
            if (!$element.hasClass('selected')) {
                $('.doc-element').removeClass('selected');
                $element.addClass('selected');
                selectedElement = $element[0];
            }

            // ✅ Start reordering
            startElementReordering($element[0], e);

            return false; // Prevent default and stop propagation
        });

        // ✅ NEW: Prevent text selection during drag
        $(document).on('selectstart', '.doc-element.is-reordering', function (e) {
            e.preventDefault();
            return false;
        });
    };

    // Update the startElementReordering function (around line 1380)
    const startElementReordering = (element, e) => {
        isReordering = true;
        reorderingElement = element;
        reorderStartY = e.clientY;

        const $element = $(element);
        const $container = $element.parent();

        // ✅ Ensure element stays selected
        $element.addClass('selected');
        selectedElement = element;

        // Create placeholder
        reorderPlaceholder = $element.clone();
        reorderPlaceholder.css({
            'opacity': '0.3',
            'background': '#e5e7eb',
            'border': '2px dashed #9ca3af',
            'height': $element.outerHeight() + 'px',
            'margin': $element.css('margin'),
            'pointer-events': 'none'
        });
        reorderPlaceholder.html('');
        reorderPlaceholder.addClass('reorder-placeholder');
        reorderPlaceholder.removeClass('selected');

        // Insert placeholder
        $element.after(reorderPlaceholder);

        // Style dragging element
        $element.css({
            'position': 'relative',
            'z-index': '1000',
            'opacity': '0.8',
            'cursor': 'grabbing',
            'box-shadow': '0 8px 16px rgba(0, 0, 0, 0.2)',
            'user-select': 'none'
        });

        // Add class for visual feedback
        $element.addClass('is-reordering');

        // ✅ Force drag handle to stay visible
        $element.find('.element-drag-handle').css({
            'opacity': '1',
            'display': 'flex',
            'cursor': 'grabbing'
        });

        //console.log('🔄 Started reordering element');

        // Attach move and end handlers
        $(document).on('mousemove.reorder', handleReorderMove);
        $(document).on('mouseup.reorder', handleReorderEnd);

        // ✅ Prevent text selection globally
        $('body').css('user-select', 'none');
    };

    // Update the handleReorderEnd function (around line 1460)
    // Replace the handleReorderEnd function (around line 1460) with this FIXED version:

    const handleReorderEnd = (e) => {
        if (!isReordering || !reorderingElement) return;

        const $element = $(reorderingElement);

        // Remove move and end handlers
        $(document).off('mousemove.reorder');
        $(document).off('mouseup.reorder');

        // ✅ CRITICAL FIX: Remove placeholder BEFORE resetting element position
        if (reorderPlaceholder && $(reorderPlaceholder).length) {
            const $placeholder = $(reorderPlaceholder);

            // Move element to placeholder position
            $element.insertBefore($placeholder);

            // NOW remove the placeholder
            $placeholder.remove();
            reorderPlaceholder = null;
        }

        // Reset element styles
        $element.css({
            'position': '',
            'z-index': '',
            'opacity': '',
            'cursor': '',
            'box-shadow': '',
            'transform': '',
            'user-select': ''
        });

        $element.removeClass('is-reordering');
        $element.addClass('selected');

        // Reset drag handle styles
        $element.find('.element-drag-handle').css({
            'opacity': '',
            'display': '',
            'cursor': ''
        });

        //console.log('✅ Finished reordering element');

        // Re-enable text selection
        $('body').css('user-select', '');

        // ✅ NEW: Cleanup any orphaned placeholders
        cleanupOrphanedPlaceholders();

        // Save state
        setTimeout(() => saveState(), 100);

        // Reset variables
        isReordering = false;
        reorderingElement = null;
        reorderStartY = 0;
    };

    const cleanupOrphanedPlaceholders = () => {
        $('.reorder-placeholder').each(function () {
            if (!$(this).siblings('.is-reordering').length) {
                //console.log('🧹 Removing orphaned placeholder');
                $(this).remove();
            }
        });
    };

    let isReordering = false;
    let reorderingElement = null;
    let reorderPlaceholder = null;
    let reorderStartY = 0;
    let reorderCurrentY = 0;

    // ✅ Handle reorder movement
    const handleReorderMove = (e) => {
        if (!isReordering || !reorderingElement) return;

        e.preventDefault();

        const $element = $(reorderingElement);
        const deltaY = e.clientY - reorderStartY;

        // Move element visually
        $element.css('transform', `translateY(${deltaY}px)`);

        // Get all sibling elements (excluding placeholder and current element)
        const $container = $element.parent();
        const $siblings = $container.children('.doc-element').not($element).not('.reorder-placeholder');

        // Find target position based on mouse Y position
        let targetElement = null;
        let insertBefore = false;

        $siblings.each(function () {
            const rect = this.getBoundingClientRect();
            const elementCenter = rect.top + rect.height / 2;

            if (e.clientY < elementCenter) {
                targetElement = this;
                insertBefore = true;
                return false; // Break loop
            } else if (e.clientY > rect.bottom) {
                targetElement = this;
                insertBefore = false;
            }
        });

        // Move placeholder to target position
        if (targetElement) {
            const $target = $(targetElement);
            if (insertBefore) {
                $(reorderPlaceholder).insertBefore($target);
            } else {
                $(reorderPlaceholder).insertAfter($target);
            }
        }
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

        // ✅ NEW: Calculate drop position relative to page container
        const rect = pageContainer.getBoundingClientRect();
        const dropX = e.clientX - rect.left;
        const dropY = e.clientY - rect.top;

        // ✅ Pass coordinates to createElement
        createElement(draggedType, pageContainer, dropX, dropY);

        draggedType = null;
    };

    let paginationTimer;

    const createElement = (type, container, dropX = 100, dropY = 100) => {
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
        <!-- ✅ CHANGED: Make the container editable instead of individual elements -->
        <div class="element-content" contenteditable="true" style="padding: 10px; border: none; background: transparent; outline: none;">
            <h2 style="font-family: 'Open Sans'; font-size: 32px; font-weight: 600; margin-bottom: 10px; color: #111827;">Heading</h2>
            <p style="font-family: 'Open Sans'; color: #6b7280; font-size: 14px;">Add text to your document.</p>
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
            <div class="element-content" style="padding: 10px; border: none; background: transparent; text-align: center;">
                <i class="far fa-image" style="font-size: 48px; color: #d1d5db; margin-bottom: 10px;"></i>
                <p style="color: #9ca3af; font-size: 14px;">Click to upload image</p>
                <input type="file" accept="image/*" style="display: none;" class="image-upload">
            </div>
        </div>
    `;
                break;

            case 'video':
                elementHTML = `
        <div class="doc-element" id="${elementId}" data-type="video">
            <div class="element-toolbar">
                <button class="element-toolbar-btn" data-action="duplicate" title="Duplicate"><i class="far fa-copy"></i></button>
                <button class="element-toolbar-btn" data-action="move" title="Move"><i class="fas fa-arrows-alt"></i></button>
                <button class="element-toolbar-btn" data-action="delete" title="Delete"><i class="far fa-trash-alt"></i></button>
            </div>
            <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
            <div class="element-content" style="padding: 10px; border: none; background: transparent; text-align: center; overflow: hidden;">
                <i class="fas fa-video" style="font-size: 48px; color: #d1d5db; margin-bottom: 10px;"></i>
                <p style="color: #9ca3af; font-size: 14px; margin-bottom: 5px;">Please select a video</p>
                <p style="color: #d1d5db; font-size: 12px;">Supported providers: YouTube, Vimeo, Dailymotion, Wistia, Inc., Vidyard, loom</p>
            </div>
        </div>
    `;
                break;

            case 'page-break':
                // Don't create a draggable element, just add a new page immediately
                addPageBreak(container);
                return; // Exit early since we're not creating a standard element

                break;
            case 'signature':
                elementHTML = `
        <div class="doc-element" id="${elementId}" data-type="signature" data-signer="contact" data-show-name="true" 
             style="position: absolute; left: ${dropX}px; top: ${dropY}px; width: 180px; height: 80px; display: flex; flex-direction: column; box-sizing: border-box;">
            <div class="element-toolbar">
                <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
            </div>
            <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
            <div class="element-content" style="cursor: move; flex: 1; display: flex; flex-direction: column; padding: 0; box-sizing: border-box; min-height: 0;">
                <label class="signature-label" style="display: block; margin: 0; padding: 4px 8px 2px 8px; font-weight: 500; color: #374151; font-size: 9px; cursor: move; line-height: 1; flex-shrink: 0; box-sizing: border-box;">Contact</label>
                <div class="signature-field" style="flex: 1 1 auto;
                                                     padding: 8px 12px; 
                                                     border: 2px dashed #ef4444; 
                                                     border-radius: 4px; 
                                                     text-align: center; 
                                                     background: #fef2f2; 
                                                     position: relative; 
                                                     display: flex; 
                                                     flex-direction: column; 
                                                     align-items: center; 
                                                     justify-content: center; 
                                                     cursor: move;
                                                     box-sizing: border-box;
                                                     overflow: hidden;
                                                     min-height: 0;
                                                     margin: 0 8px 4px 8px;">
                    <i class="fas fa-signature" style="font-size: 14px; color: #ef4444; margin-bottom: 2px;"></i>
                    <p class="signature-placeholder" style="color: #ef4444; font-weight: 500; margin: 0; font-size: 9px;">Signature</p>
                    <span class="required-badge" style="position: absolute; top: 2px; right: 2px; background: #ef4444; color: white; padding: 0px 4px; border-radius: 6px; font-size: 8px;">*</span>
                </div>
            </div>
            <div class="resize-handle resize-handle-se" style="position: absolute; bottom: -4px; right: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: se-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-sw" style="position: absolute; bottom: -4px; left: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: sw-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-ne" style="position: absolute; top: -4px; right: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: ne-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-nw" style="position: absolute; top: -4px; left: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: nw-resize; z-index: 10;"></div>
        </div>
    `;
                break;

            case 'text-field':
                elementHTML = `
        <div class="doc-element" id="${elementId}" data-type="text-field" data-signer="contact" data-required="false"
             style="position: absolute; left: ${dropX}px; top: ${dropY}px; width: 250px; height: 60px; display: flex; flex-direction: column; box-sizing: border-box;">
            <div class="element-toolbar">
                <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
            </div>
            <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
            <div class="element-content" style="cursor: move; flex: 1; display: flex; flex-direction: column; padding: 0; box-sizing: border-box; min-height: 0;">
                <label class="textfield-label" style="display: block; margin: 0; padding: 4px 8px 2px 8px; font-weight: 500; color: #374151; font-size: 9px; cursor: move; line-height: 1; flex-shrink: 0; box-sizing: border-box;">Contact</label>
                <div class="textfield-field" style="flex: 1 1 auto;
                                                     padding: 6px 8px; 
                                                     border: 2px dashed #ef4444; 
                                                     border-radius: 4px; 
                                                     background: #fef2f2; 
                                                     position: relative; 
                                                     display: flex; 
                                                     align-items: center;
                                                     justify-content: center;
                                                     cursor: move;
                                                     box-sizing: border-box;
                                                     overflow: hidden;
                                                     min-height: 0;
                                                     margin: 0 8px 4px 8px;">
                    <p class="textfield-placeholder" style="color: #ef4444; font-weight: 500; margin: 0; font-size: 11px;">Enter value</p>
                    <span class="required-badge" style="position: absolute; top: 2px; right: 2px; background: #ef4444; color: white; padding: 0px 4px; border-radius: 6px; font-size: 8px; display: none;">*</span>
                </div>
            </div>
            <div class="resize-handle resize-handle-se" style="position: absolute; bottom: -4px; right: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: se-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-sw" style="position: absolute; bottom: -4px; left: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: sw-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-ne" style="position: absolute; top: -4px; right: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: ne-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-nw" style="position: absolute; top: -4px; left: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: nw-resize; z-index: 10;"></div>
        </div>
    `;
                break;

            case 'date':
                elementHTML = `
        <div class="doc-element" id="${elementId}" data-type="date" data-signer="contact" data-required="true" 
             data-date-format="YYYY-MM-DD" data-available-dates="any"
             style="position: absolute; left: ${dropX}px; top: ${dropY}px; width: 200px; height: 60px; display: flex; flex-direction: column; box-sizing: border-box;">
            <div class="element-toolbar">
                <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
            </div>
            <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
            <div class="element-content" style="cursor: move; flex: 1; display: flex; flex-direction: column; padding: 0; box-sizing: border-box; min-height: 0;">
                <label class="date-label" style="display: block; margin: 0; padding: 4px 8px 2px 8px; font-weight: 500; color: #374151; font-size: 9px; cursor: move; line-height: 1; flex-shrink: 0; box-sizing: border-box;">Contact</label>
                <div class="date-field" style="flex: 1 1 auto;
                                               padding: 8px 12px; 
                                               border: 2px dashed #ef4444; 
                                               border-radius: 4px; 
                                               background: #fef2f2; 
                                               position: relative; 
                                               display: flex; 
                                               align-items: center; 
                                               justify-content: center; 
                                               cursor: move;
                                               box-sizing: border-box;
                                               overflow: hidden;
                                               min-height: 0;
                                               margin: 0 8px 4px 8px;">
                    <i class="far fa-calendar-alt" style="font-size: 14px; color: #ef4444; margin-right: 8px;"></i>
                    <p class="date-placeholder" style="color: #ef4444; font-weight: 500; margin: 0; font-size: 11px;">Select date</p>
                    <span class="required-badge" style="position: absolute; top: 2px; right: 2px; background: #ef4444; color: white; padding: 0px 4px; border-radius: 6px; font-size: 8px;">*</span>
                </div>
            </div>
            <div class="resize-handle resize-handle-se" style="position: absolute; bottom: -4px; right: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: se-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-sw" style="position: absolute; bottom: -4px; left: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: sw-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-ne" style="position: absolute; top: -4px; right: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: ne-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-nw" style="position: absolute; top: -4px; left: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: nw-resize; z-index: 10;"></div>
        </div>
    `;
                break;

            case 'table':
                elementHTML = `
                    <div class="doc-element" id="${elementId}" data-type="table">
                        <div class="element-toolbar">
                            <button class="element-toolbar-btn" data-action="duplicate" title="Duplicate"><i class="far fa-copy"></i></button>
                            <button class="element-toolbar-btn" data-action="move" title="Move"><i class="fas fa-arrows-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="delete" title="Delete"><i class="far fa-trash-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="add-row-above" title="Add Row Above"><i class="fas fa-arrow-up"></i></button>
                            <button class="element-toolbar-btn" data-action="add-row-below" title="Add Row Below"><i class="fas fa-arrow-down"></i></button>
                            <button class="element-toolbar-btn" data-action="add-column-left" title="Add Column Left"><i class="fas fa-arrow-left"></i></button>
                            <button class="element-toolbar-btn" data-action="add-column-right" title="Add Column Right"><i class="fas fa-arrow-right"></i></button>
                            <button class="element-toolbar-btn" data-action="delete-row" title="Delete Row"><i class="fas fa-minus"></i></button>
                            <button class="element-toolbar-btn" data-action="delete-column" title="Delete Column"><i class="fas fa-times"></i></button>
                            <button class="element-toolbar-btn" data-action="merge-cells" title="Merge Cells"><i class="fas fa-compress-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="split-cell" title="Split Cell"><i class="fas fa-expand-alt"></i></button>
                            <button class="element-toolbar-btn" data-action="table-header" title="Toggle Header"><i class="fas fa-heading"></i></button>
                            <button class="element-toolbar-btn" data-action="table-borders" title="Toggle Borders"><i class="fas fa-border-all"></i></button>
                            <button class="element-toolbar-btn" data-action="table-bg-color" title="Background Color"><i class="fas fa-fill-drip"></i></button>
                            <button class="element-toolbar-btn" data-action="table-text-color" title="Text Color"><i class="fas fa-palette"></i></button>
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
        <div class="doc-element" id="${elementId}" data-type="checkbox" data-signer="contact" data-required="true" data-pre-checked="false"
             style="position: absolute; left: ${dropX}px; top: ${dropY}px; width: 40px; height: 40px;">
            <div class="element-toolbar">
                <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
            </div>
            <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
            <div class="element-content" style="cursor: move; display: flex; align-items: center; justify-content: center; width: 100%; height: 100%;">
                <div class="checkbox-field" style="width: 24px; height: 24px; border: 2px solid #3b82f6; border-radius: 4px; background: white; position: relative; cursor: pointer; display: flex; align-items: center; justify-content: center;">
                    <i class="fas fa-check checkbox-icon" style="display: none; color: #3b82f6; font-size: 16px;"></i>
                </div>
            </div>
        </div>
    `;
                break;

            case 'initials':
                elementHTML = `
        <div class="doc-element" id="${elementId}" data-type="initials" data-signer="contact" data-required="true"
             style="position: absolute; left: ${dropX}px; top: ${dropY}px; width: 120px; height: 70px; display: flex; flex-direction: column; box-sizing: border-box;">
            <div class="element-toolbar">
                <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
            </div>
            <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
            <div class="element-content" style="cursor: move; flex: 1; display: flex; flex-direction: column; padding: 0; box-sizing: border-box; min-height: 0;">
                <label class="initials-label" style="display: block; margin: 0; padding: 4px 8px 2px 8px; font-weight: 500; color: #374151; font-size: 9px; cursor: move; line-height: 1; flex-shrink: 0; box-sizing: border-box;">Contact</label>
                <div class="initials-field" style="flex: 1 1 auto;
                                                    padding: 8px 12px; 
                                                    border: 2px dashed #8b5cf6; 
                                                    border-radius: 4px; 
                                                    text-align: center; 
                                                    background: #f5f3ff; 
                                                    position: relative; 
                                                    display: flex; 
                                                    flex-direction: column; 
                                                    align-items: center; 
                                                    justify-content: center; 
                                                    cursor: move;
                                                    box-sizing: border-box;
                                                    overflow: hidden;
                                                    min-height: 0;
                                                    margin: 0 8px 4px 8px;">
                    <i class="fas fa-user-edit" style="font-size: 14px; color: #8b5cf6; margin-bottom: 2px;"></i>
                    <p class="initials-placeholder" style="color: #8b5cf6; font-weight: 500; margin: 0; font-size: 9px;">Initials</p>
                    <span class="required-badge" style="position: absolute; top: 2px; right: 2px; background: #8b5cf6; color: white; padding: 0px 4px; border-radius: 6px; font-size: 8px;">*</span>
                </div>
            </div>
            <div class="resize-handle resize-handle-se" style="position: absolute; bottom: -4px; right: -4px; width: 8px; height: 8px; background: #8b5cf6; border: 1px solid white; border-radius: 50%; cursor: se-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-sw" style="position: absolute; bottom: -4px; left: -4px; width: 8px; height: 8px; background: #8b5cf6; border: 1px solid white; border-radius: 50%; cursor: sw-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-ne" style="position: absolute; top: -4px; right: -4px; width: 8px; height: 8px; background: #8b5cf6; border: 1px solid white; border-radius: 50%; cursor: ne-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-nw" style="position: absolute; top: -4px; left: -4px; width: 8px; height: 8px; background: #8b5cf6; border: 1px solid white; border-radius: 50%; cursor: nw-resize; z-index: 10;"></div>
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

        selectElement($element[0]);

        // ✅ NEW: Check pagination after adding element
        setTimeout(() => {
            if (type === 'text' || type === 'table') {
                handleTextPagination($element);
            }
            saveState();
        }, 100);
    };

    // ✅ NEW: Check if element would overflow page and move to next page
    //const checkPageOverflow = ($element) => {
    //    const $page = $element.closest('.page-container');
    //    const pageHeight = 1123; // A4 height in pixels
    //    const pagePadding = 80; // Top and bottom padding (40px each)
    //    const availableHeight = pageHeight - pagePadding;

    //    // Calculate total height of all elements in page
    //    let totalHeight = 0;
    //    $page.find('.doc-element').each(function () {
    //        const $el = $(this);
    //        const elHeight = $el.outerHeight(true); // Include margins
    //        totalHeight += elHeight;
    //    });

    //    // If content exceeds available height, move overflow elements to next page
    //    if (totalHeight > availableHeight) {
    //        //console.log('⚠️ Page overflow detected, moving elements to next page');

    //        // Get or create next page
    //        let $nextPage = $page.next('.page-container');
    //        if (!$nextPage.length) {
    //            addNewPage();
    //            $nextPage = $page.next('.page-container');
    //        }

    //        // Move overflowing elements to next page
    //        let currentHeight = 0;
    //        const $elements = $page.find('.doc-element');

    //        $elements.each(function () {
    //            const $el = $(this);
    //            const elHeight = $el.outerHeight(true);
    //            currentHeight += elHeight;

    //            // If this element causes overflow, move it and all subsequent elements
    //            if (currentHeight > availableHeight) {
    //                $el.detach().appendTo($nextPage);
    //            }
    //        });

    //        // Recursively check the next page
    //        if ($nextPage.find('.doc-element').length > 0) {
    //            checkPageOverflow($nextPage.find('.doc-element').first());
    //        }

    //        setTimeout(() => saveState(), 100);
    //    }
    //};

    //const selectElement = (element) => {
    //    // Disable cell selection on previously selected table
    //    if (selectedElement && $(selectedElement).data('type') === 'table') {
    //        disableTableCellSelection($(selectedElement));
    //    }

    //    $('.doc-element').removeClass('selected');
    //    $('#textFormattingToolbar').removeClass('show');

    //    $(element).addClass('selected');
    //    selectedElement = element;

    //    const toolbar = $(element).find('.element-toolbar')[0];
    //    if (toolbar) {
    //        toolbar.offsetHeight;
    //    }

    //    const type = $(element).data('type');

    //    if (type === 'text' || type === 'table') {
    //        $('#rightPanel').removeClass('hidden');

    //        setTimeout(() => {
    //            $('#textFormattingToolbar').addClass('show');

    //            const $content = $(element).find('.element-content');
    //            const firstEditableElement = $content.find('[contenteditable="true"]').first();
    //            if (firstEditableElement.length) {
    //                updateTextStyleDropdown(firstEditableElement[0]);
    //            }
    //        }, 50);

    //        loadElementProperties(element);

    //        // ✅ Enable cell selection for tables
    //        if (type === 'table') {
    //            enableTableCellSelection($(element));
    //        }
    //    } else {
    //        $('#rightPanel').addClass('hidden');
    //    }
    //};

    const loadElementProperties = (element) => {
        const $content = $(element).find('.element-content');

        const bgColor = $content.css('background-color');
        $('#bgColor').val(rgbToHex(bgColor));

        $('#marginTop').val(parseInt($content.css('margin-top')) || 0);
        $('#marginRight').val(parseInt($content.css('margin-right')) || 0);
        $('#marginBottom').val(parseInt($content.css('margin-bottom')) || 0);
        $('#marginLeft').val(parseInt($content.css('margin-left')) || 0);

        $('#paddingTop').val(parseInt($content.css('padding-top')) || 0);
        $('#paddingRight').val(parseInt($content.css('padding-right')) || 0);
        $('#paddingBottom').val(parseInt($content.css('padding-bottom')) || 0);
        $('#paddingLeft').val(parseInt($content.css('padding-left')) || 0);
    };

    const updateElementProperty = () => {
        if (!selectedElement) return;

        const $content = $(selectedElement).find('.element-content');
        const bgColor = $('#bgColor').val();

        $content.css('background-color', bgColor);
    };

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

    const rgbToHex = (rgb) => {
        if (!rgb || rgb === 'transparent') return '#ffffff';

        const match = rgb.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
        if (!match) return '#ffffff';

        const hex = (x) => ("0" + parseInt(x).toString(16)).slice(-2);
        return "#" + hex(match[1]) + hex(match[2]) + hex(match[3]);
    };

    const addNewPage = () => {
        const pageCount = $('.page-container').length;
        const newPageId = `page-${pageCount + 1}`;

        const newPage = `
        <div class="page-container" id="${newPageId}" data-page="${pageCount + 1}" 
             style="min-height: 1123px; max-height: 1123px; overflow: visible; position: relative;">
            <!-- Three-dot menu for page deletion -->
            <div class="page-menu-container" style="position: absolute; top: 10px; right: 10px; z-index: 100;">
                <button class="page-menu-btn" 
                        data-page-id="${newPageId}"
                        title="Page options"
                        style="background: white; border: 1px solid #d1d5db; color: #374151; 
                               cursor: pointer; padding: 6px 10px; border-radius: 6px;
                               display: flex; align-items: center; justify-content: center;
                               transition: all 0.2s; font-size: 18px; font-weight: bold;
                               box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);">
                    ⋮
                </button>
                <div class="page-dropdown-menu" 
                     data-page-id="${newPageId}"
                     style="display: none; position: absolute; right: 0; top: 100%;
                            background: white; border: 1px solid #e5e7eb; border-radius: 6px;
                            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15); z-index: 1000;
                            min-width: 150px; margin-top: 4px;">
                    <button class="page-delete-option" 
                            data-page-id="${newPageId}"
                            style="width: 100%; padding: 10px 16px; border: none; background: transparent;
                                   text-align: left; cursor: pointer; color: #ef4444; font-size: 14px;
                                   transition: background 0.2s; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-trash-alt" style="width: 16px;"></i>
                        Delete Page
                    </button>
                </div>
            </div>
        </div>
    `;

        $('#addPageBtn').before(newPage);

        const pageEl = document.getElementById(newPageId);
        pageEl.addEventListener('dragover', handleDragOver);
        pageEl.addEventListener('drop', handleDrop);

        setTimeout(() => saveState(), 100);
    };

    // ✅ CORRECTED: Simply add a new blank page after the current page
    // ✅ CORRECTED: Add page break with menu
    const addPageBreak = (container) => {
        // Get the page where the page break was added
        const $currentPage = $(container);
        const currentPageNumber = $currentPage.data('page');

        console.log('📄 Adding new page after page:', currentPageNumber);

        // Get all pages after the current page
        const $subsequentPages = $(`.page-container[data-page]`).filter(function () {
            return $(this).data('page') > currentPageNumber;
        });

        // Increment page numbers for all subsequent pages
        $subsequentPages.each(function () {
            const oldPageNum = $(this).data('page');
            const newPageNum = oldPageNum + 1;
            $(this).data('page', newPageNum);
            $(this).attr('id', `page-${newPageNum}`);

            // ✅ UPDATE: Also update menu data attributes
            $(this).find('.page-menu-btn').attr('data-page-id', `page-${newPageNum}`).data('page-id', `page-${newPageNum}`);
            $(this).find('.page-dropdown-menu').attr('data-page-id', `page-${newPageNum}`).data('page-id', `page-${newPageNum}`);
            $(this).find('.page-delete-option').attr('data-page-id', `page-${newPageNum}`).data('page-id', `page-${newPageNum}`);
        });

        // Create a completely new blank page immediately after current page
        const newPageNumber = currentPageNumber + 1;
        const newPageId = `page-${newPageNumber}`;

        // ✅ FIX: Include the page menu in the new page
        const newPage = `
        <div class="page-container" id="${newPageId}" data-page="${newPageNumber}" 
             style="min-height: 1123px; max-height: 1123px; overflow: visible; position: relative;">
            <!-- Three-dot menu for page deletion -->
            <div class="page-menu-container" style="position: absolute; top: 10px; right: 10px; z-index: 100;">
                <button class="page-menu-btn" 
                        data-page-id="${newPageId}"
                        title="Page options"
                        style="background: white; border: 1px solid #d1d5db; color: #374151; 
                               cursor: pointer; padding: 6px 10px; border-radius: 6px;
                               display: flex; align-items: center; justify-content: center;
                               transition: all 0.2s; font-size: 18px; font-weight: bold;
                               box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);">
                    ⋮
                </button>
                <div class="page-dropdown-menu" 
                     data-page-id="${newPageId}"
                     style="display: none; position: absolute; right: 0; top: 100%;
                            background: white; border: 1px solid #e5e7eb; border-radius: 6px;
                            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15); z-index: 1000;
                            min-width: 150px; margin-top: 4px;">
                    <button class="page-delete-option" 
                            data-page-id="${newPageId}"
                            style="width: 100%; padding: 10px 16px; border: none; background: transparent;
                                   text-align: left; cursor: pointer; color: #ef4444; font-size: 14px;
                                   transition: background 0.2s; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-trash-alt" style="width: 16px;"></i>
                        Delete Page
                    </button>
                </div>
            </div>
        </div>
    `;

        // Insert after current page
        $currentPage.after(newPage);

        const pageEl = document.getElementById(newPageId);
        pageEl.addEventListener('dragover', handleDragOver);
        pageEl.addEventListener('drop', handleDrop);

        // ✅ CRITICAL: Reinitialize event handlers for the new menu
        reinitializePageMenuHandlers();

        // Update the "Add Page" button position (it should be at the end)
        $('#addPageBtn').appendTo('#documentCanvas');

        setTimeout(() => saveState(), 100);

        //console.log('✅ New blank page with menu added:', newPageId);
    };

    //const saveTemplate = async () => {
    //    const templateData = {
    //        name: 'New Template',
    //        pages: []
    //    };

    //    $('.page-container').each(function () {
    //        const pageData = {
    //            pageNumber: $(this).data('page'),
    //            elements: []
    //        };

    //        $(this).find('.doc-element').each(function () {
    //            const elementData = {
    //                id: $(this).attr('id'),
    //                type: $(this).data('type'),
    //                content: $(this).find('.element-content').html()
    //            };
    //            pageData.elements.push(elementData);
    //        });

    //        templateData.pages.push(pageData);
    //    });

    //    try {
    //        const response = await fetch('/api/template/save', {
    //            method: 'POST',
    //            headers: {
    //                'Content-Type': 'application/json'
    //            },
    //            body: JSON.stringify(templateData)
    //        });

    //        if (response.ok) {
    //            alert('Template saved successfully!');
    //        } else {
    //            alert('Failed to save template');
    //        }
    //    } catch (error) {
    //        console.error('Error:', error);
    //        alert('An error occurred while saving');
    //    }
    //};

    $(document).on('click', function (e) {
        // ✅ FIX: Better detection for clicks outside elements
        const $target = $(e.target);

        // Check if clicking on any of these should keep selection
        const shouldKeepSelection =
            $target.closest('.doc-element').length ||
            $target.closest('.right-panel').length ||
            $target.closest('#rightPanel').length ||
            $target.closest('.text-formatting-toolbar').length ||
            $target.closest('.left-sidebar').length ||
            $target.closest('#leftSidebar').length ||
            $target.closest('.element-toolbar').length ||
            $target.closest('.element-toolbar-btn').length;

        // If clicking outside all of these, deselect
        if (!shouldKeepSelection) {
            // Disable table cell selection if a table was selected
            if (selectedElement && $(selectedElement).data('type') === 'table') {
                disableTableCellSelection($(selectedElement));
            }

            $('.doc-element').removeClass('selected');
            selectedElement = null;
            $('#textFormattingToolbar').removeClass('show');
            $('#rightPanel').addClass('hidden');
        }
    });

    $('#textStyle').on('change', function () {
        const style = $(this).val();
        applyTextStyle(style);

        setTimeout(() => saveState(), 100);
    });

    const applyTextStyle = (style) => {
        if (!selectedElement) return;

        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;

        const $element = $(selectedElement);
        const $content = $element.find('.element-content');

        let targetElement = $(selection.anchorNode).closest('[contenteditable="true"]');

        if (!targetElement.length) {
            targetElement = $content.find('[contenteditable="true"]').first();
        }

        if (!targetElement.length) return;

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

        const currentContent = targetElement.html();
        const currentAlign = targetElement.css('text-align') || 'left';
        const currentColor = targetElement.css('color') || '#111827';
        const currentFontFamily = targetElement.css('font-family') || 'Open Sans';

        // ✅ CRITICAL FIX: Ensure new element has contenteditable="true"
        const newElement = $(`<${config.tag} contenteditable="true"></${config.tag}>`);

        newElement.css({
            'font-family': currentFontFamily,
            'font-size': config.fontSize,
            'font-weight': config.fontWeight,
            'line-height': config.lineHeight,
            'margin': config.margin,
            'text-align': currentAlign,
            'color': currentColor
        });

        // ✅ ADDED: Ensure contenteditable is REALLY set
        newElement.attr('contenteditable', 'true');
        newElement.attr('tabindex', '0');

        newElement.html(currentContent);

        targetElement.replaceWith(newElement);

        // ✅ Force the new element to be editable
        newElement[0].contentEditable = 'true';

        newElement.focus();

        $('#textStyle').val(style);
        updateTextStyleDropdown(newElement[0]);

        // Save state after creating new element
        setTimeout(() => saveState(), 100);
    };

    const updateTextStyleDropdown = (element) => {
        if (!element) return;

        const selection = window.getSelection();
        let targetElement = element;

        // If text is selected, get the parent element of selection
        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            const range = selection.getRangeAt(0);
            const container = range.commonAncestorContainer;
            targetElement = container.nodeType === 3 ? container.parentElement : container;
        }

        const tagName = targetElement.tagName.toLowerCase();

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
        $('#textStyle').val(style);

        const $el = $(targetElement);

        // ✅ IMPROVED: Better font family detection with proper cleanup
        const fontFamily = window.getComputedStyle(targetElement).fontFamily || $el.css('font-family');

        if (fontFamily) {
            // ✅ Clean the font family string more aggressively
            let cleanFont = fontFamily
                .split(',')[0]              // Get first font in stack
                .replace(/['"]/g, '')       // Remove quotes
                .replace(/\\/g, '')         // Remove backslashes
                .trim();                     // Remove whitespace

            //console.log('🔍 Raw font family:', fontFamily);
            //console.log('🔍 Cleaned font:', cleanFont);

            let fontMatched = false;

            // ✅ Try exact match first (case-insensitive)
            $('#fontFamily option').each(function () {
                const optionValue = $(this).val().trim();
                const optionText = $(this).text().trim();

                if (optionValue.toLowerCase() === cleanFont.toLowerCase() ||
                    optionText.toLowerCase() === cleanFont.toLowerCase()) {
                    $('#fontFamily').val($(this).val());
                    fontMatched = true;
                    //console.log('✅ Font matched:', $(this).val());
                    return false; // Break loop
                }
            });

            // ✅ If no exact match, try partial match (for fonts with spaces)
            if (!fontMatched) {
                $('#fontFamily option').each(function () {
                    const optionValue = $(this).val().trim().toLowerCase();
                    const cleanFontLower = cleanFont.toLowerCase();

                    if (optionValue.includes(cleanFontLower) || cleanFontLower.includes(optionValue)) {
                        $('#fontFamily').val($(this).val());
                        fontMatched = true;
                        //console.log('✅ Font partially matched:', $(this).val());
                        return false; // Break loop
                    }
                });
            }

            // If still no match, default to Open Sans
            if (!fontMatched) {
                $('#fontFamily').val('Open Sans');
                //console.log('⚠️ Font not found, defaulting to Open Sans. Detected:', cleanFont);
            }
        } else {
            $('#fontFamily').val('Open Sans');
        }

        // Update font size
        const fontSize = window.getComputedStyle(targetElement).fontSize || $el.css('font-size');
        if (fontSize) {
            const sizeInPx = Math.round(parseFloat(fontSize)) + 'px';
            const sizeExists = $(`#fontSize option[value="${sizeInPx}"]`).length > 0;
            if (sizeExists) {
                $('#fontSize').val(sizeInPx);
            } else {
                $('#fontSize').val('14px');
            }
        }

        // Update line spacing
        const lineHeight = window.getComputedStyle(targetElement).lineHeight || $el.css('line-height');
        if (lineHeight && $('#lineSpacing').length) {
            let lineHeightValue = lineHeight;

            if (lineHeight !== 'normal' && lineHeight.includes('px')) {
                const fontSizeValue = parseFloat(window.getComputedStyle(targetElement).fontSize);
                const lineHeightPx = parseFloat(lineHeight);
                lineHeightValue = (lineHeightPx / fontSizeValue).toFixed(1);
            }

            const lineSpacingExists = $(`#lineSpacing option[value="${lineHeightValue}"]`).length > 0;
            if (lineSpacingExists) {
                $('#lineSpacing').val(lineHeightValue);
            }
        }

        // Update text color
        const color = window.getComputedStyle(targetElement).color || $el.css('color');
        if (color && $('#textColor').length) {
            const hexColor = rgbToHex(color);
            $('#textColor').val(hexColor);
            $('#textColorIndicator').css('background-color', hexColor);
        }

        // Update text alignment
        const textAlign = window.getComputedStyle(targetElement).textAlign || $el.css('text-align') || 'left';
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

        // Update formatting buttons
        updateFormattingButtons(targetElement);
    };

    // ✅ COMPLETED: Update formatting buttons - ADD THIS COMPLETION
    const updateFormattingButtons = (element) => {
        if (!element) return;

        const $el = $(element);
        const selection = window.getSelection();

        // ✅ FIX 3: Check both element styles AND selected text styles
        let isBold = false;
        let isItalic = false;
        let isUnderline = false;
        let isStrikethrough = false;

        // Check if text is selected
        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            // Check styles of selected text by creating a temporary element
            const range = selection.getRangeAt(0);
            const container = range.commonAncestorContainer;
            const parentElement = container.nodeType === 3 ? container.parentElement : container;

            // Check computed styles of the parent element
            const computedStyle = window.getComputedStyle(parentElement);

            isBold = parseInt(computedStyle.fontWeight) >= 600 || computedStyle.fontWeight === 'bold';
            isItalic = computedStyle.fontStyle === 'italic';
            isUnderline = computedStyle.textDecoration.includes('underline') ||
                computedStyle.textDecorationLine.includes('underline');
            isStrikethrough = computedStyle.textDecoration.includes('line-through') ||
                computedStyle.textDecorationLine.includes('line-through');
        } else {
            // No selection - check element styles
            const fontWeight = $el.css('font-weight');
            isBold = parseInt(fontWeight) >= 600 || fontWeight === 'bold';

            const fontStyle = $el.css('font-style');
            isItalic = fontStyle === 'italic';

            const textDecoration = $el.css('text-decoration');
            isUnderline = textDecoration.includes('underline');
            isStrikethrough = textDecoration.includes('line-through');
        }

        // Update button states
        $('[data-command="bold"]').toggleClass('active', isBold);
        $('[data-command="italic"]').toggleClass('active', isItalic);
        $('[data-command="underline"]').toggleClass('active', isUnderline);
        $('[data-command="strikeThrough"]').toggleClass('active', isStrikethrough);

        //console.log('✅ Formatting buttons updated:', { isBold, isItalic, isUnderline, isStrikethrough });
    };

    // ✅ Handle text formatting for bold, italic, underline, strikethrough - ADD THIS NEW FUNCTION
    // ✅ FIXED: Handle text formatting - only apply to selected text (around line 2750)
    const handleTextFormatting = (command) => {
        if (!selectedElement) return;

        const selection = window.getSelection();

        // ✅ CRITICAL FIX: ONLY apply formatting if text is actually selected
        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            // User has selected text - use document.execCommand
            //console.log(`✅ Applying ${command} to selected text`);

            // Use execCommand for selected text (this is the standard way)
            document.execCommand(command, false, null);

            // ✅ IMPORTANT: Update toolbar button state after applying
            setTimeout(() => {
                const element = $(selection.anchorNode).closest('[contenteditable="true"]')[0];
                if (element) {
                    updateFormattingButtons(element);
                }
            }, 10);

            // Save state
            setTimeout(() => saveState(), 100);
        } else {
            // ✅ NEW: No selection - do NOTHING (don't apply to entire element)
            console.warn('⚠️ No text selected. Please select text to apply formatting.');

            // ✅ OPTIONAL: Show a brief warning to user
            if (typeof toastr !== 'undefined') {
                toastr.warning('Please select text first');
            }
        }
    };

    // ✅ NEW: Update properties panel when image is selected
    const loadImageProperties = (element) => {
        const $content = $(element).find('.element-content');
        const $img = $content.find('img');

        if ($img.length) {
            // Get image properties
            const imageUrl = $img.attr('src') || '';

            // ✅ FIXED: Better alignment detection
            const marginLeft = $img.css('margin-left');
            const marginRight = $img.css('margin-right');

            let imageAlign = 'center'; // Default to center

            if (marginLeft === '0px' && marginRight === 'auto') {
                imageAlign = 'left';
            } else if (marginLeft === 'auto' && marginRight === '0px') {
                imageAlign = 'right';
            }

            const width = $img.css('width');
            const height = $img.css('height');

            // Update image properties panel
            $('#imageUrl').val(imageUrl);
            updateImageAlignButtons(imageAlign);

            // Get image effects
            const filter = $img.css('filter') || '';
            const isGrayscale = filter.includes('grayscale');
            updateImageEffectButtons(isGrayscale ? 'bw' : 'color');

            // Get background color of container
            const bgColor = $content.css('background-color');
            $('#imageBgColor').val(rgbToHex(bgColor));

            // Get dimensions
            $('#imageHeight').val(parseInt(height) || '');
            $('#imageWidth').val(parseInt(width) || '');

            // Load padding values
            $('#imagePaddingTop').val(parseInt($content.css('padding-top')) || 0);
            $('#imagePaddingRight').val(parseInt($content.css('padding-right')) || 0);
            $('#imagePaddingBottom').val(parseInt($content.css('padding-bottom')) || 0);
            $('#imagePaddingLeft').val(parseInt($content.css('padding-left')) || 0);

            // Load margin values
            $('#imageMarginTop').val(parseInt($content.css('margin-top')) || 0);
            $('#imageMarginRight').val(parseInt($content.css('margin-right')) || 0);
            $('#imageMarginBottom').val(parseInt($content.css('margin-bottom')) || 0);
            $('#imageMarginLeft').val(parseInt($content.css('margin-left')) || 0);
        }
    };

    // ✅ NEW: Update alignment buttons
    const updateImageAlignButtons = (align) => {
        $('.align-btn').removeClass('active');
        $(`.align-btn[data-align="${align}"]`).addClass('active');
    };

    // ✅ NEW: Update effect buttons
    const updateImageEffectButtons = (effect) => {
        $('.effect-btn').removeClass('active');
        $(`.effect-btn[data-effect="${effect}"]`).addClass('active');
    };

    // Update the selectElement function to show image properties (around line 740)
    const selectElement = (element) => {
        // Disable cell selection on previously selected table
        if (selectedElement && $(selectedElement).data('type') === 'table') {
            disableTableCellSelection($(selectedElement));
        }

        // Remove resize handles from previously selected image
        if (selectedElement && $(selectedElement).data('type') === 'image') {
            ImageResizer.removeAllResizeHandles();
        }

        $('.doc-element').removeClass('selected');
        $('#textFormattingToolbar').removeClass('show');

        $(element).addClass('selected');
        selectedElement = element;

        const toolbar = $(element).find('.element-toolbar')[0];
        if (toolbar) {
            toolbar.offsetHeight;
        }

        const type = $(element).data('type');

        if (type === 'text' || type === 'table') {
            $('#rightPanel').removeClass('hidden');
            $('#propertiesImage').hide();
            $('#propertiesVideo').hide();
            $('#propertiesSignature').hide();
            $('#propertiesTextField').hide();
            $('#propertiesDate').hide();
            $('#propertiesInitials').hide();
            $('#propertiesCheckbox').hide();
            $('#propertiesGeneral').show();
            setTimeout(() => {
                $('#textFormattingToolbar').addClass('show');

                const $content = $(element).find('.element-content');
                const firstEditableElement = $content.find('[contenteditable="true"]').first();
                if (firstEditableElement.length) {
                    updateTextStyleDropdown(firstEditableElement[0]);
                }
            }, 50);

            loadElementProperties(element);

            if (type === 'table') {
                enableTableCellSelection($(element));
            }
        } else if (type === 'image') {
            $('#rightPanel').removeClass('hidden');
            $('#propertiesGeneral').hide();
            $('#propertiesVideo').hide();
            $('#propertiesSignature').hide();
            $('#propertiesTextField').hide();
            $('#propertiesDate').hide();
            $('#propertiesInitials').hide();
            $('#propertiesCheckbox').hide();
            $('#propertiesImage').show();
            loadImageProperties(element);

            setTimeout(() => {
                ImageResizer.addResizeHandles($(element));
            }, 50);
        } else if (type === 'video') {
            $('#rightPanel').removeClass('hidden');
            $('#propertiesGeneral').hide();
            $('#propertiesImage').hide();
            $('#propertiesTextField').hide();
            $('#propertiesSignature').hide();
            $('#propertiesDate').hide();
            $('#propertiesInitials').hide();
            $('#propertiesCheckbox').hide();
            $('#propertiesVideo').show();
            loadVideoProperties(element);
            // Around line 3970 in selectElement function
        } else if (type === 'signature') {
            $('#rightPanel').removeClass('hidden');
            $('#propertiesGeneral').hide();
            $('#propertiesImage').hide();
            $('#propertiesVideo').hide();
            $('#propertiesTextField').hide();
            $('#propertiesDate').hide();
            $('#propertiesInitials').hide();
            $('#propertiesCheckbox').hide();
            $('#propertiesSignature').show();
            loadSignatureProperties(element);

            // ✅ NEW: Ensure resize handles are visible
            const $element = $(element);
            if ($element.find('.resize-handle').length === 0) {
                const resizeHandles = `
            <div class="resize-handle resize-handle-se" style="position: absolute; bottom: -4px; right: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: se-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-sw" style="position: absolute; bottom: -4px; left: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: sw-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-ne" style="position: absolute; top: -4px; right: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: ne-resize; z-index: 10;"></div>
            <div class="resize-handle resize-handle-nw" style="position: absolute; top: -4px; left: -4px; width: 8px; height: 8px; background: #ef4444; border: 1px solid white; border-radius: 50%; cursor: nw-resize; z-index: 10;"></div>
        `;
                $element.append(resizeHandles);
            }
        } else if (type === 'text-field') {
            // ✅ NEW: Show properties panel for text field
            $('#rightPanel').removeClass('hidden');
            $('#propertiesGeneral').hide();
            $('#propertiesImage').hide();
            $('#propertiesVideo').hide();
            $('#propertiesSignature').hide();
            $('#propertiesDate').hide();
            $('#propertiesInitials').hide();
            $('#propertiesCheckbox').hide();
            $('#propertiesTextField').show();
            loadTextFieldProperties(element);
        } else if (type === 'date') {
            $('#rightPanel').removeClass('hidden');
            $('#propertiesGeneral').hide();
            $('#propertiesImage').hide();
            $('#propertiesVideo').hide();
            $('#propertiesSignature').hide();
            $('#propertiesTextField').hide();
            $('#propertiesInitials').hide();
            $('#propertiesCheckbox').hide();
            $('#propertiesDate').show(); // ✅ NEW: Show date properties panel
            loadDateProperties(element);
        } else if (type === 'initials') {
            $('#rightPanel').removeClass('hidden');
            $('#propertiesGeneral').hide();
            $('#propertiesImage').hide();
            $('#propertiesVideo').hide();
            $('#propertiesSignature').hide();
            $('#propertiesTextField').hide();
            $('#propertiesDate').hide();
            $('#propertiesCheckbox').hide();
            $('#propertiesInitials').show();
            loadInitialsProperties(element);
        } else if (type === 'checkbox') {
            $('#rightPanel').removeClass('hidden');
            $('#propertiesGeneral').hide();
            $('#propertiesImage').hide();
            $('#propertiesVideo').hide();
            $('#propertiesSignature').hide();
            $('#propertiesTextField').hide();
            $('#propertiesDate').hide();
            $('#propertiesInitials').hide();
            $('#propertiesCheckbox').show();
            loadCheckboxProperties(element);
        } else {
            $('#rightPanel').addClass('hidden');
        }
    };

    // ✅ NEW: Add event handlers for image properties (add these after the existing event listeners)
    $(document).on('change', '#imageUrl', function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'image') return;

        const imageUrl = $(this).val();
        const $element = $(selectedElement).find('.element-content');

        if (imageUrl) {
            $element.html(`
    <img src="${imageUrl}" style="max-width: 100%; height: auto; border-radius: 6px;">
    <input type="file" accept="image/*" style="display: none;" class="image-upload">
`);

            setTimeout(() => saveState(), 100);
        }
    });

    $(document).on('click', '.align-btn', function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'image') return;

        const align = $(this).data('align');
        const $img = $(selectedElement).find('img');

        updateImageAlignButtons(align);

        if (align === 'left') {
            $img.css({
                'display': 'block',
                'margin-left': '0',
                'margin-right': 'auto'
            });
        } else if (align === 'center') {
            $img.css({
                'display': 'block',
                'margin-left': 'auto',
                'margin-right': 'auto'
            });
        } else if (align === 'right') {
            $img.css({
                'display': 'block',
                'margin-left': 'auto',
                'margin-right': '0'
            });
        }

        setTimeout(() => saveState(), 100);
    });

    $(document).on('click', '.effect-btn', function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'image') return;

        const effect = $(this).data('effect');
        const $img = $(selectedElement).find('img');

        updateImageEffectButtons(effect);

        if (effect === 'color') {
            $img.css('filter', 'none');
        } else if (effect === 'bw') {
            $img.css('filter', 'grayscale(100%)');
        }

        setTimeout(() => saveState(), 100);
    });

    $(document).on('change', '#imageBgColor', function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'image') return;

        const bgColor = $(this).val();
        $(selectedElement).find('.element-content').css('background-color', bgColor);

        setTimeout(() => saveState(), 100);
    });

    $(document).on('input', '#imageHeight, #imageWidth', debounce(function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'image') return;

        const $img = $(selectedElement).find('img');
        const $container = $(selectedElement).find('.element-content');
        const height = $('#imageHeight').val();
        const width = $('#imageWidth').val();

        const containerWidth = $container.width();

        //console.log('Container width:', containerWidth);
        //console.log('Requested width:', width);
        //console.log('Requested height:', height);

        // ✅ FIX: If both width and height are empty or "Auto", reset to original size
        if ((!width || width.toLowerCase() === 'auto') && (!height || height.toLowerCase() === 'auto')) {
            $img.css({
                'width': 'auto',
                'height': 'auto',
                'max-width': '100%',
                'max-height': 'none',
                'display': 'block',
                'border-radius': '6px'
            });

            setTimeout(() => {
                $('#imageWidth').val('');
                $('#imageHeight').val('');
            }, 100);
        } else if (width || height) {
            // ✅ REMOVED: Don't add 'px' here since inputs are type="number"
            if ((!width || width.toLowerCase() === 'auto') && height) {
                $img.css({
                    'width': 'auto',
                    'height': height + 'px',  // Add px when applying to CSS
                    'max-width': '100%',
                    'max-height': 'none',
                    'display': 'block',
                    'border-radius': '6px'
                });
            } else if (width && (!height || height.toLowerCase() === 'auto')) {
                let finalWidth = Math.min(parseInt(width), containerWidth);
                $img.css({
                    'width': finalWidth + 'px',  // Add px when applying to CSS
                    'height': 'auto',
                    'max-width': 'none',
                    'max-height': 'none',
                    'display': 'block',
                    'border-radius': '6px'
                });
            } else {
                let finalWidth = Math.min(parseInt(width), containerWidth);
                $img.css({
                    'width': finalWidth + 'px',  // Add px when applying to CSS
                    'height': parseInt(height) + 'px',  // Add px when applying to CSS
                    'max-width': 'none',
                    'max-height': 'none',
                    'display': 'block',
                    'border-radius': '6px'
                });
            }

            //console.log('Applied width:', $img.css('width'));
            //console.log('Applied height:', $img.css('height'));
        }

        saveState();
    }, 500));

    // ✅ NEW: Image padding input handlers
    $(document).on('input', '#imagePaddingTop, #imagePaddingRight, #imagePaddingBottom, #imagePaddingLeft', debounce(function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'image') return;

        const $content = $(selectedElement).find('.element-content');

        // ✅ FIX: Get numeric values directly (no need to add 'px' in input)
        const paddingTop = $('#imagePaddingTop').val() || '0';
        const paddingRight = $('#imagePaddingRight').val() || '0';
        const paddingBottom = $('#imagePaddingBottom').val() || '0';
        const paddingLeft = $('#imagePaddingLeft').val() || '0';

        $content.css({
            'padding-top': paddingTop + 'px',
            'padding-right': paddingRight + 'px',
            'padding-bottom': paddingBottom + 'px',
            'padding-left': paddingLeft + 'px'
        });

        saveState();
    }, 500));

    // ✅ NEW: Image margin input handlers
    $(document).on('input', '#imageMarginTop, #imageMarginRight, #imageMarginBottom, #imageMarginLeft', debounce(function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'image') return;

        const $content = $(selectedElement).find('.element-content');

        // ✅ FIX: Get numeric values directly (no need to add 'px' in input)
        const marginTop = $('#imageMarginTop').val() || '0';
        const marginRight = $('#imageMarginRight').val() || '0';
        const marginBottom = $('#imageMarginBottom').val() || '0';
        const marginLeft = $('#imageMarginLeft').val() || '0';

        $content.css({
            'margin-top': marginTop + 'px',
            'margin-right': marginRight + 'px',
            'margin-bottom': marginBottom + 'px',
            'margin-left': marginLeft + 'px'
        });

        saveState();
    }, 500));

    // Replace the ENTIRE #imageUploadIcon click handler (around line 2250) with this simpler version:

    // ✅ UPDATED: Properties panel upload button - opens media modal
    $(document).on('click', '#imageUploadIcon', function (e) {
        e.preventDefault();
        e.stopPropagation();

        //console.log('✅ Properties upload icon clicked');

        if (!selectedElement || $(selectedElement).data('type') !== 'image') {
            console.error('❌ No image element selected');
            return;
        }

        // Open the media storage modal
        MediaStorage.open(selectedElement);
    });

    // ✅ Media Storage Module - UPDATED with better event handling
    const MediaStorage = (() => {
        let currentFolder = 'my-media';
        let selectedImage = null;
        let targetElement = null;

        const openMediaModal = (element) => {
            targetElement = element;
            $('#mediaStorageModal').fadeIn(200);
            loadFolders();
            loadFiles(currentFolder);
        };

        const closeMediaModal = () => {
            $('#mediaStorageModal').fadeOut(200);
            targetElement = null;
            selectedImage = null;
        };

        // Load all folders with file counts
        async function loadFolders() {
            try {
                //console.log('📂 Loading folders...');
                const response = await fetch('/api/media/folders');

                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }

                const folders = await response.json();
                //console.log('📂 Folders loaded:', folders);

                renderFolders(folders);

                // Auto-select current folder after rendering
                if (currentFolder) {
                    selectFolder(currentFolder);
                }
            } catch (error) {
                console.error('❌ Error loading folders:', error);
                showErrorMessage('Failed to load folders: ' + error.message);
            }
        }

        // Render folders in the UI
        function renderFolders(folders) {
            const foldersList = $('#foldersList');
            foldersList.empty();

            if (!folders || folders.length === 0) {
                foldersList.html(`
                <div style="text-align: center; padding: 40px; color: #9ca3af;">
                    <p>No folders found. Create one to get started!</p>
                </div>
            `);
                return;
            }

            folders.forEach(folder => {
                const folderHtml = createFolderElement(folder.name, folder.fileCount);
                foldersList.append(folderHtml);
            });

            //console.log('✅ Folders rendered:', folders.length);
        }

        // Create folder HTML element
        function createFolderElement(name, fileCount) {
            return `
        <div class="folder-item" 
             data-folder-name="${name}"
             style="display: flex; align-items: center; justify-content: space-between; 
                    padding: 12px 16px; border: 1px solid #e5e7eb; border-radius: 8px; 
                    cursor: pointer; transition: all 0.2s; margin-bottom: 8px; background: white;
                    position: relative;">
            <div style="display: flex; align-items: center; gap: 12px; flex: 1;">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
                </svg>
                <span style="font-weight: 500; color: #374151;">${name}</span>
            </div>
            <div style="display: flex; align-items: center; gap: 10px;">
                <span class="folder-count" 
                      data-folder="${name}"
                      style="font-size: 14px; color: #6b7280; background: #f3f4f6; 
                             padding: 4px 12px; border-radius: 12px;">
                    ${fileCount} ${fileCount === 1 ? 'file' : 'files'}
                </span>
                ${name !== 'All' && name !== 'all' ? `
                    <div class="folder-menu-container" style="position: relative;">
                        <button class="folder-menu-btn" 
                                data-folder-name="${name}"
                                title="More options"
                                style="background: transparent; border: none; color: #6b7280; 
                                       cursor: pointer; padding: 6px 10px; border-radius: 4px;
                                       display: flex; align-items: center; justify-content: center;
                                       transition: all 0.2s; font-size: 18px; font-weight: bold;">
                            ⋮
                        </button>
                        <div class="folder-dropdown-menu" 
                             data-folder-name="${name}"
                             style="display: none; position: absolute; right: 0; top: 100%;
                                    background: white; border: 1px solid #e5e7eb; border-radius: 6px;
                                    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); z-index: 1000;
                                    min-width: 150px; margin-top: 4px;">
                            <button class="folder-delete-option" 
                                    data-folder-name="${name}"
                                    style="width: 100%; padding: 10px 16px; border: none; background: transparent;
                                           text-align: left; cursor: pointer; color: #ef4444; font-size: 14px;
                                           transition: background 0.2s; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-trash-alt"></i>
                                Delete Folder
                            </button>
                        </div>
                    </div>
                ` : ''}
            </div>
        </div>
    `;
        }

        // Add these event handlers in the MediaStorage.initEventHandlers() function

        // ✅ Three-dot menu button click
        $(document).off('click.folderMenuBtn').on('click.folderMenuBtn', '.folder-menu-btn', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const folderName = $(this).data('folder-name');
            const $menu = $(`.folder-dropdown-menu[data-folder-name="${folderName}"]`);

            // Close all other menus
            $('.folder-dropdown-menu').not($menu).hide();

            // Toggle this menu
            $menu.toggle();

            //console.log('📋 Menu toggled for folder:', folderName);
        });

        // ✅ Delete option click in dropdown
        $(document).off('click.folderDeleteOption').on('click.folderDeleteOption', '.folder-delete-option', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const folderName = $(this).data('folder-name');

            // Hide the menu
            $('.folder-dropdown-menu').hide();

            // Show confirmation modal
            if (folderName) {
                //console.log('🗑️ Delete clicked for folder:', folderName);
                showDeleteFolderConfirmation(folderName);
            }
        });

        // ✅ Close dropdown when clicking outside
        $(document).off('click.closeDropdown').on('click.closeDropdown', function (e) {
            if (!$(e.target).closest('.folder-menu-container').length) {
                $('.folder-dropdown-menu').hide();
            }
        });

        // ✅ Hover effects for menu button and delete option
        $(document).off('mouseenter.folderMenuBtn').on('mouseenter.folderMenuBtn', '.folder-menu-btn', function () {
            $(this).css('background', '#f3f4f6');
        });

        $(document).off('mouseleave.folderMenuBtn').on('mouseleave.folderMenuBtn', '.folder-menu-btn', function () {
            $(this).css('background', 'transparent');
        });

        $(document).off('mouseenter.folderDeleteOption').on('mouseenter.folderDeleteOption', '.folder-delete-option', function () {
            $(this).css('background', '#fef2f2');
        });

        $(document).off('mouseleave.folderDeleteOption').on('mouseleave.folderDeleteOption', '.folder-delete-option', function () {
            $(this).css('background', 'transparent');
        });

        // Add the deleteFolder function (after the createFolder function, around line 1970)

        // Delete folder
        async function deleteFolder(folderName) {
            if (!folderName || folderName === 'All' || folderName === 'all') {
                showErrorMessage('Cannot delete this folder');
                return;
            }

            try {
                showLoadingMessage('Deleting folder...');

                const response = await fetch('/api/media/delete-folder', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        Name: folderName,
                        Storage: 'media'
                    })
                });

                const result = await response.json();

                if (response.ok) {
                    showSuccessMessage('Folder deleted successfully!');

                    // If we're currently viewing the deleted folder, switch to "my-media"
                    if (currentFolder === folderName) {
                        currentFolder = 'my-media';
                    }

                    // Reload folders and files
                    await loadFolders();
                    await loadFiles(currentFolder);

                    return result;
                } else {
                    throw new Error(result.message || 'Failed to delete folder');
                }
            } catch (error) {
                console.error('❌ Delete folder error:', error);
                showErrorMessage(error.message || 'Failed to delete folder');
                throw error;
            }
        }

        // Add these functions inside the MediaStorage module (around line 2050, before the return statement)

        // Rename file
        // Rename file (around line 2569)
        async function renameFile(fileUrl, newName) {
            try {
                showLoadingMessage('Renaming file...');

                const response = await fetch('/api/media/rename-file', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        FileUrl: fileUrl,
                        NewName: newName,
                        Folder: currentFolder,
                        Storage: 'media'
                    })
                });

                const result = await response.json();

                if (response.ok) {
                    showSuccessMessage('File renamed successfully!');
                    await loadFiles(currentFolder);
                    return result;
                } else {
                    throw new Error(result.message || 'Failed to rename file');
                }
            } catch (error) {
                console.error('❌ Rename file error:', error);
                showErrorMessage(error.message || 'Failed to rename file');
                throw error;
            }
        }

        // Move file to another folder
        async function moveFile(fileUrl, fileName, sourceFolder, targetFolder) {
            try {
                showLoadingMessage('Moving file...');

                const response = await fetch('/api/media/move-file', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        FileUrl: fileUrl,
                        FileName: fileName,
                        SourceFolder: sourceFolder,
                        TargetFolder: targetFolder,
                        Storage: 'media'
                    })
                });

                const result = await response.json();

                if (response.ok) {
                    showSuccessMessage(`File moved to "${targetFolder}" successfully!`);

                    // Update folder counts
                    if (result.sourceFolderCount !== undefined) {
                        updateFolderCount(sourceFolder, result.sourceFolderCount);
                    }
                    if (result.targetFolderCount !== undefined) {
                        updateFolderCount(targetFolder, result.targetFolderCount);
                    }

                    await loadFiles(currentFolder);
                    return result;
                } else {
                    throw new Error(result.message || 'Failed to move file');
                }
            } catch (error) {
                console.error('❌ Move file error:', error);
                showErrorMessage(error.message || 'Failed to move file');
                throw error;
            }
        }

        // Delete file
        // Delete file (Update around line 2593)
        async function deleteFile(fileUrl, fileName) {
            try {
                showLoadingMessage('Deleting file...');

                // ✅ FIX: Ensure fileUrl is properly formatted
                let fullUrl = fileUrl;

                // If the URL is relative, make it absolute
                if (fileUrl && !fileUrl.startsWith('http')) {
                    // Get the base URL from the current page
                    const baseUrl = window.location.origin;
                    fullUrl = fileUrl.startsWith('/') ? baseUrl + fileUrl : baseUrl + '/' + fileUrl;
                }

                

                const response = await fetch('/api/media/delete-file', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        FileUrl: fullUrl,  // Use the full URL
                        FileName: fileName,
                        Folder: currentFolder,
                        Storage: 'media'
                    })
                });

                const result = await response.json();

                if (response.ok) {
                    showSuccessMessage('File deleted successfully!');

                    // Update folder counts
                    if (result.folderCount !== undefined) {
                        updateFolderCount(currentFolder, result.folderCount);
                    }
                    if (result.totalFileCount !== undefined) {
                        updateFolderCount('All', result.totalFileCount);
                    }

                    await loadFiles(currentFolder);
                    return result;
                } else {
                    throw new Error(result.message || 'Failed to delete file');
                }
            } catch (error) {
                console.error('❌ Delete file error:', error);
                showErrorMessage(error.message || 'Failed to delete file');
                throw error;
            }
        }

        // Select folder and load its files
        function selectFolder(folderName) {
            //console.log('📁 Selecting folder:', folderName);
            currentFolder = folderName;

            // Update UI to show selected state
            $('.folder-item').css({
                'background': 'white',
                'border-color': '#e5e7eb'
            });

            const $selectedFolder = $(`.folder-item[data-folder-name="${folderName}"]`);
            $selectedFolder.css({
                'background': '#eff6ff',
                'border-color': '#3b82f6'
            });

            // ✅ NEW: Disable upload button when "All" folder is selected
            const $uploadBtn = $('#btnUploadMedia');
            if (folderName === 'All' || folderName === 'all') {
                $uploadBtn.prop('disabled', true).css({
                    'opacity': '0.5',
                    'cursor': 'not-allowed'
                });
                //console.log('🚫 Upload button disabled for "All" folder');
            } else {
                $uploadBtn.prop('disabled', false).css({
                    'opacity': '1',
                    'cursor': 'pointer'
                });
                //console.log('✅ Upload button enabled');
            }

            // Load files for this folder
            loadFiles(folderName);
        }

        // Update specific folder count
        function updateFolderCount(folderName, newCount) {
            //console.log(`📊 Updating folder count: ${folderName} = ${newCount}`);

            const $folderCount = $(`.folder-count[data-folder="${folderName}"]`);
            if ($folderCount.length) {
                $folderCount.text(`${newCount} ${newCount === 1 ? 'file' : 'files'}`);
                //console.log('✅ Folder count updated in UI');
            } else {
                console.warn('⚠️ Folder count element not found for:', folderName);
            }
        }

        // Load files for a specific folder
        // Load files for a specific folder
        async function loadFiles(folderName) {
            try {
                //console.log('📄 Loading files for folder:', folderName);

                let files = [];

                // ✅ Special handling for "All" - load from all folders client-side
                if (folderName === 'All') {
                    // Get all folders
                    const foldersResponse = await fetch('/api/media/folders');
                    if (!foldersResponse.ok) {
                        throw new Error(`HTTP error! status: ${foldersResponse.ok}`);
                    }

                    const folders = await foldersResponse.json();

                    // Load files from each folder (excluding "All" itself to prevent duplication)
                    for (const folder of folders) {
                        if (folder.name !== 'All' && folder.name !== 'all') {
                            const filesResponse = await fetch(`/api/media/files?folder=${encodeURIComponent(folder.name)}`);
                            if (filesResponse.ok) {
                                const folderFiles = await filesResponse.json();

                                // ✅ ADDED: Filter out duplicates based on URL
                                folderFiles.forEach(file => {
                                    if (!files.some(f => f.url === file.url)) {
                                        files.push(file);
                                    }
                                });
                            }
                        }
                    }
                } else {
                    // Load files from specific folder
                    const response = await fetch(`/api/media/files?folder=${encodeURIComponent(folderName)}`);

                    if (!response.ok) {
                        throw new Error(`HTTP error! status: ${response.status}`);
                    }

                    files = await response.json();
                }

                //console.log('📄 Files loaded:', files.length);
                renderFiles(files);
            } catch (error) {
                console.error('❌ Error loading files:', error);
                showErrorMessage('Failed to load files');
            }
        }

        // Render files in the grid
        function renderFiles(files) {
            const filesList = $('#filesList');
            filesList.empty();

            if (!files || files.length === 0) {
                filesList.html(`
                <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: #9ca3af;">
                    <p>No files in this folder. Upload some images!</p>
                </div>
            `);
                return;
            }

            files.forEach(file => {
                const fileHtml = createFileElement(file);
                filesList.append(fileHtml);
            });

            //console.log('✅ Files rendered:', files.length);
        }

        // Create file HTML element
        // Create file HTML element (Update this function around line 2145)
        // Update createFileElement function (around line 2145)
        function createFileElement(file) {
            // ✅ Ensure URL is properly formatted
            const fileUrl = file.url || file.fileUrl || '';

            return `
        <div class="file-item" 
             data-file-url="${fileUrl}"
             data-file-name="${file.name}"
             data-file-folder="${file.folder || currentFolder}"
             style="border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; 
                    cursor: pointer; transition: all 0.2s; background: white; position: relative;">
            
            <!-- Three-dot menu button -->
            <div class="file-menu-container" style="position: absolute; top: 8px; right: 8px; z-index: 10;">
                <button class="file-menu-btn" 
                        data-file-url="${fileUrl}"
                        data-file-name="${file.name}"
                        title="More options"
                        style="background: rgba(255, 255, 255, 0.9); border: none; color: #374151; 
                               cursor: pointer; padding: 6px 10px; border-radius: 6px;
                               display: flex; align-items: center; justify-content: center;
                               transition: all 0.2s; font-size: 18px; font-weight: bold;
                               box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);">
                    ⋮
                </button>
                <div class="file-dropdown-menu" 
                     data-file-url="${fileUrl}"
                     data-file-name="${file.name}"
                     data-file-folder="${file.folder || currentFolder}"
                     style="display: none; position: absolute; right: 0; top: 100%;
                            background: white; border: 1px solid #e5e7eb; border-radius: 6px;
                            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15); z-index: 1000;
                            min-width: 180px; margin-top: 4px;">
                    <!-- Menu options here -->
                    <button class="file-menu-option file-delete-option" 
                            data-file-url="${fileUrl}"
                            data-file-name="${file.name}"
                            style="width: 100%; padding: 10px 16px; border: none; background: transparent;
                                   text-align: left; cursor: pointer; color: #ef4444; font-size: 14px;
                                   transition: background 0.2s; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-trash-alt" style="width: 16px;"></i>
                        Move to Trash
                    </button>
                </div>
            </div>

            <div style="aspect-ratio: 16/9; background: #f3f4f6; overflow: hidden;">
                <img src="${fileUrl}" 
                     alt="${file.name}" 
                     style="width: 100%; height: 100%; object-fit: cover;">
            </div>
            <div style="padding: 12px;">
                <p style="margin: 0; font-size: 14px; color: #374151; 
                          overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" 
                   title="${file.name}">
                    ${file.name}
                </p>
                <p style="margin: 4px 0 0 0; font-size: 12px; color: #9ca3af;">
                    ${formatFileSize(file.size)}
                </p>
            </div>
        </div>
    `;
        }

        // Format file size
        function formatFileSize(bytes) {
            if (bytes < 1024) return bytes + ' B';
            if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
            return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
        }

        // Upload image
        async function uploadImage(file, folderName) {
            if (!file) {
                showErrorMessage('Please select a file to upload');
                return;
            }

            const formData = new FormData();
            formData.append('file', file);
            formData.append('folder', folderName);
            formData.append('storage', 'media');

            try {
                //console.log('⬆️ Uploading file to folder:', folderName);
                showLoadingMessage('Uploading...');

                const response = await fetch('/api/media/upload', {
                    method: 'POST',
                    body: formData
                });

                const result = await response.json();

                if (response.ok) {
                    //console.log('✅ Upload successful:', result);

                    // ✅ Update the specific folder count
                    updateFolderCount(result.folderName, result.fileCount);

                    // ✅ NEW: Update the "All" folder count with total count
                    if (result.totalFileCount !== undefined) {
                        updateFolderCount('All', result.totalFileCount);
                    }

                    // ✅ Reload files for current folder
                    await loadFiles(currentFolder);

                    showSuccessMessage('Image uploaded successfully!');

                    // Clear file input
                    $('#hiddenFileInput').val('');

                    return result;
                } else {
                    throw new Error(result.message || 'Upload failed');
                }
            } catch (error) {
                console.error('❌ Upload error:', error);
                showErrorMessage('Failed to upload image');
                throw error;
            }
        }

        // Create new folder
        async function createFolder(folderName) {
            if (!folderName || folderName.trim() === '') {
                showErrorMessage('Please enter a folder name');
                return;
            }

            try {
                showLoadingMessage('Creating folder...');

                const response = await fetch('/api/media/create-folder', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        Name: folderName,
                        Storage: 'media'
                    })
                });

                const result = await response.json();

                if (response.ok) {
                    showSuccessMessage('Folder created successfully!');

                    // Reload folders
                    await loadFolders();

                    // Clear input
                    $('#folderNameInput').val('');

                    // Close modal
                    $('#createFolderModal').fadeOut(200);

                    return result;
                } else {
                    throw new Error(result.message || 'Failed to create folder');
                }
            } catch (error) {
                console.error('Create folder error:', error);
                showErrorMessage(error.message || 'Failed to create folder');
                throw error;
            }
        }

        // Notification functions
        function showSuccessMessage(message) {
            if (typeof toastr !== 'undefined') {
                toastr.success(message);
            } else {
                //console.log('✅', message);
            }
        }

        function showErrorMessage(message) {
            if (typeof toastr !== 'undefined') {
                toastr.error(message);
            } else {
                console.error('❌', message);
                alert(message);
            }
        }

        function showLoadingMessage(message) {
            if (typeof toastr !== 'undefined') {
                toastr.info(message);
            } else {
                //console.log('⏳', message);
            }
        }

        const applyImageToElement = () => {
            if (!selectedImage || !targetElement) {
                console.warn('⚠️ No image or target element selected');
                return;
            }

            //console.log('✅ Applying image to element:', selectedImage);

            const $element = $(targetElement);
            $element.find('.element-content').html(`
        <img src="${selectedImage}" style="max-width: 100%; height: auto; border-radius: 6px; display: block; margin-left: auto; margin-right: auto;">
        <input type="file" accept="image/*" style="display: none;" class="image-upload">
    `);

            closeMediaModal();
            setTimeout(() => saveState(), 100);
        };

        const initEventHandlers = () => {
            //console.log('🔧 Initializing MediaStorage event handlers...');

            // ✅ Close modal
            $(document).off('click.closeMediaModal').on('click.closeMediaModal', '#closeMediaModal', closeMediaModal);

            // ✅ Create folder button
            $(document).off('click.btnCreateFolder').on('click.btnCreateFolder', '#btnCreateFolder', (e) => {
                e.preventDefault();
                e.stopPropagation();
                $('#createFolderModal').fadeIn(200);
            });

            $(document).off('click.closeCreateFolderModal').on('click.closeCreateFolderModal', '#closeCreateFolderModal, #cancelCreateFolder', () => {
                $('#createFolderModal').fadeOut(200);
                $('#folderNameInput').val('');
            });

            $(document).off('click.saveCreateFolder').on('click.saveCreateFolder', '#saveCreateFolder', async () => {
                const folderName = $('#folderNameInput').val().trim();
                if (folderName) {
                    await createFolder(folderName);
                } else {
                    alert('Please enter a folder name');
                }
            });

            // ✅ Upload button
            $(document).off('click.btnUploadMedia').on('click.btnUploadMedia', '#btnUploadMedia', (e) => {
                e.preventDefault();
                e.stopPropagation();
                $('#hiddenFileInput').click();
            });

            // ✅ NEW: Folder delete button click - using event delegation
            $(document).off('click.folderDeleteBtn').on('click.folderDeleteBtn', '.folder-delete-btn', function (e) {
                e.preventDefault();
                e.stopPropagation(); // Prevent folder selection when clicking delete

                const folderName = $(this).data('folder-name');
                if (folderName) {
                    //console.log('🗑️ Delete folder clicked:', folderName);

                    // Show confirmation modal
                    showDeleteFolderConfirmation(folderName);
                }
            });

            $(document).off('change.hiddenFileInput').on('change.hiddenFileInput', '#hiddenFileInput', async function (e) {
                const file = e.target.files[0];
                if (file) {
                    //console.log('📁 File selected:', file.name);
                    await uploadImage(file, currentFolder);
                }
                this.value = '';
            });

            // ✅ Folder click - using event delegation
            $(document).off('click.folderItem').on('click.folderItem', '#foldersList', function (e) {
                const $folderItem = $(e.target).closest('.folder-item');
                if ($folderItem.length) {
                    const folderName = $folderItem.data('folder-name');
                    if (folderName) {
                        //console.log('📁 Folder clicked:', folderName);
                        selectFolder(folderName);
                    }
                }
            });

            // ✅ File selection
            $(document).off('click.fileItem').on('click.fileItem', '#filesList', function (e) {
                const $fileItem = $(e.target).closest('.file-item');
                if ($fileItem.length) {
                    selectedImage = $fileItem.data('file-url');
                    //console.log('🖼️ Image selected:', selectedImage);

                    // Visual feedback
                    $('.file-item').css('border-color', '#e5e7eb');
                    $fileItem.css('border-color', '#3b82f6');
                }
            });

            // ✅ Double click to apply image
            $(document).off('dblclick.fileItem').on('dblclick.fileItem', '#filesList', function (e) {
                const $fileItem = $(e.target).closest('.file-item');
                if ($fileItem.length) {
                    selectedImage = $fileItem.data('file-url');
                    //console.log('🖼️ Image double-clicked:', selectedImage);
                    applyImageToElement();
                }
            });

            // ✅ Dropdown filter change
            $(document).off('change.mediaFilter').on('change.mediaFilter', '#mediaStorageFilter', function () {
                const selectedFolder = $(this).val();
                //console.log('📁 Dropdown changed to:', selectedFolder);
                selectFolder(selectedFolder);
            });

            // Add these event handlers in the MediaStorage.initEventHandlers() function (around line 2300)

            // ✅ File menu button click
            $(document).off('click.fileMenuBtn').on('click.fileMenuBtn', '.file-menu-btn', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const fileUrl = $(this).data('file-url');
                const $menu = $(`.file-dropdown-menu[data-file-url="${fileUrl}"]`);

                // Close all other menus
                $('.file-dropdown-menu').not($menu).hide();

                // Toggle this menu
                $menu.toggle();

                //console.log('📋 File menu toggled for:', fileUrl);
            });

            // ✅ Select option - applies image to element
            $(document).off('click.fileSelectOption').on('click.fileSelectOption', '.file-select-option', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const fileUrl = $(this).data('file-url');
                $('.file-dropdown-menu').hide();

                selectedImage = fileUrl;
                applyImageToElement();
            });

            // ✅ Rename option
            $(document).off('click.fileRenameOption').on('click.fileRenameOption', '.file-rename-option', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const fileUrl = $(this).data('file-url');
                const fileName = $(this).data('file-name');

                $('.file-dropdown-menu').hide();
                showRenameFileModal(fileUrl, fileName);
            });

            // ✅ Move to folder option
            $(document).off('click.fileMoveOption').on('click.fileMoveOption', '.file-move-option', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const fileUrl = $(this).data('file-url');
                const fileName = $(this).data('file-name');
                const currentFolderName = $(this).data('file-folder');

                $('.file-dropdown-menu').hide();
                showMoveFileModal(fileUrl, fileName, currentFolderName);
            });

            // ✅ Delete option
            $(document).off('click.fileDeleteOption').on('click.fileDeleteOption', '.file-delete-option', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const fileUrl = $(this).data('file-url');
                const fileName = $(this).data('file-name');

                $('.file-dropdown-menu').hide();
                showDeleteFileConfirmation(fileUrl, fileName);
            });

            // ✅ Close dropdown when clicking outside
            $(document).off('click.closeFileDropdown').on('click.closeFileDropdown', function (e) {
                if (!$(e.target).closest('.file-menu-container').length) {
                    $('.file-dropdown-menu').hide();
                }
            });

            // ✅ Hover effects
            $(document).off('mouseenter.fileMenuBtn').on('mouseenter.fileMenuBtn', '.file-menu-btn', function () {
                $(this).css('background', 'rgba(255, 255, 255, 1)');
            });

            $(document).off('mouseleave.fileMenuBtn').on('mouseleave.fileMenuBtn', '.file-menu-btn', function () {
                $(this).css('background', 'rgba(255, 255, 255, 0.9)');
            });

            $(document).off('mouseenter.fileMenuOption').on('mouseenter.fileMenuOption', '.file-menu-option', function () {
                if ($(this).hasClass('file-delete-option')) {
                    $(this).css('background', '#fef2f2');
                } else {
                    $(this).css('background', '#f9fafb');
                }
            });

            $(document).off('mouseleave.fileMenuOption').on('mouseleave.fileMenuOption', '.file-menu-option', function () {
                $(this).css('background', 'transparent');
            });


            // ✅ UPDATED: Signature signer dropdown change with status badges
            $(document).on('change', '#signatureSigner', function () {
                if (!selectedElement || $(selectedElement).data('type') !== 'signature') return;

                const signerEmail = $(this).val();
                $(selectedElement).data('signer', signerEmail);

                // Get the recipient name from the selected option
                const selectedOption = $(this).find('option:selected');
                const recipientName = selectedOption.data('name') || selectedOption.text();

                // Update label with actual recipient name
                $(selectedElement).find('.signature-label').text(recipientName);

                // ✅ NEW: Update status badges dynamically
                updateSignatureStatusBadges(signerEmail);

                setTimeout(() => saveState(), 100);
            });

            // ✅ Signature placeholder change
            $(document).on('input', '#signaturePlaceholder', function () {
                if (!selectedElement || $(selectedElement).data('type') !== 'signature') return;

                const placeholder = $(this).val();
                $(selectedElement).find('.signature-placeholder').text(placeholder || 'Signature');

                setTimeout(() => saveState(), 100);
            });

            // ✅ Show signer name checkbox
            $(document).on('change', '#signatureShowName', function () {
                if (!selectedElement || $(selectedElement).data('type') !== 'signature') return;

                const showName = $(this).is(':checked');
                $(selectedElement).data('show-name', showName);

                // Show/hide label
                if (showName) {
                    $(selectedElement).find('.signature-label').show();
                } else {
                    $(selectedElement).find('.signature-label').hide();
                }

                setTimeout(() => saveState(), 100);
            });

            // ✅ Click handler for signature element
            $(document).off('click.signatureElement').on('click.signatureElement', '.doc-element[data-type="signature"]', function (e) {
                const $docElement = $(this);
                const $target = $(e.target);

                if ($target.closest('.element-toolbar-btn').length) {
                    return;
                }

                e.preventDefault();
                e.stopPropagation();

                const wasSelected = $docElement.hasClass('selected');

                if (wasSelected) {
                    $docElement.removeClass('selected');
                    selectedElement = null;
                    $('#rightPanel').addClass('hidden');
                    $('#textFormattingToolbar').removeClass('show');
                } else {
                    selectElement($docElement[0]);
                }

                return false;
            });

            // ✅ FIXED: Handle Enter key in contenteditable elements - ALLOW MULTIPLE LINES
            $(document).on('keydown', '[contenteditable="true"]', function (e) {
                // Allow Enter to create new lines naturally
                if (e.key === 'Enter') {
                    // Let the browser handle it naturally
                    setTimeout(() => saveState(), 100);
                    return true;
                }

                if (e.key === 'Backspace') {
                    const text = $(this).text().trim();
                    const selection = window.getSelection();

                    // If completely empty and backspace pressed, prevent default
                    if (!text && selection.rangeCount > 0) {
                        const range = selection.getRangeAt(0);
                        if (range.startOffset === 0 && range.endOffset === 0) {
                            e.preventDefault();
                            return false;
                        }
                    }
                }
            });

            // ✅ OPTIONAL: Also check on keyup for ultra-responsive updates
            $(document).on('keyup', '[contenteditable="true"]', function (e) {
                // Only check on keys that change content
                const contentChangingKeys = ['Backspace', 'Delete', 'Enter', 'Space'];

                if (contentChangingKeys.includes(e.key) || e.key.length === 1) {
                    const $element = $(this).closest('.doc-element');

                    if ($element.data('type') === 'text') {
                        handleTextPagination($element);
                    }
                }
            });

            // ✅ Add cleanup button event handler in initEventListeners
            $(document).on('click', '#btnCleanup', function (e) {
                e.preventDefault();
                e.stopPropagation();
                cleanupEmptyLines();
            });

            // ✅ FIXED: Paste handler with immediate pagination check
            $(document).on('paste', '[contenteditable="true"]', function (e) {
                e.preventDefault();

                const clipboardData = e.originalEvent.clipboardData || window.clipboardData;
                const pastedData = clipboardData.getData('text/html') || clipboardData.getData('text/plain');

                if (!pastedData) return;

                console.log('📋 Pasting content');

                const selection = window.getSelection();
                if (!selection.rangeCount) return;

                const range = selection.getRangeAt(0);

                // Create a temporary div to clean HTML
                const $temp = $('<div>').html(pastedData);

                // Remove background colors
                $temp.find('*').each(function () {
                    $(this).css('background-color', '');
                    $(this).css('background', '');
                });

                // Get cleaned HTML
                let cleanedHtml = $temp.html();

                // Insert at cursor position
                range.deleteContents();
                const fragment = document.createRange().createContextualFragment(cleanedHtml);
                range.insertNode(fragment);

                // Move cursor to end of pasted content
                const newRange = document.createRange();
                newRange.setStartAfter(fragment.lastChild || range.startContainer);
                newRange.collapse(true);

                selection.removeAllRanges();
                selection.addRange(newRange);

                // ✅ NEW: Check pagination IMMEDIATELY after paste
                const $element = $(this).closest('.doc-element');
                if ($element.data('type') === 'text') {
                    console.log('📋 Checking pagination after paste...');
                    handleTextPagination($element);
                }

                // Debounced save
                setTimeout(() => saveState(), 100);
            });
        };

        // Update the return statement at the end of MediaStorage module (around line 2800)
        return {
            init: initEventHandlers,
            open: openMediaModal,
            close: closeMediaModal,
            deleteFolder: deleteFolder,
            renameFile: renameFile,      // ✅ Add this
            moveFile: moveFile,          // ✅ Add this
            deleteFile: deleteFile       // ✅ Add this
        };
    })();

    // ✅ ADD: Date Picker Module (add this after the MediaStorage module, around line 3800)
    // ✅ REPLACE: Date Picker Module with FIXED scroll positioning (replace the entire DatePicker module around line 3800)
    const DatePicker = (() => {
        let currentDate = new Date();
        let selectedDate = null;
        let targetElement = null;
        let repositionTimer = null;

        // Open date picker as inline popover
        const openDatePicker = (element) => {
            targetElement = element;
            const $element = $(element);

            // Get current selected date if any
            const currentValue = $element.find('.date-placeholder').text();
            if (currentValue && currentValue !== 'Select date') {
                try {
                    selectedDate = new Date(currentValue);
                    currentDate = new Date(selectedDate);
                } catch (e) {
                    currentDate = new Date();
                    selectedDate = null;
                }
            } else {
                currentDate = new Date();
                selectedDate = null;
            }

            // Position the picker near the element
            positionPicker($element);
            renderCalendar();
            $('#datePickerPopover').fadeIn(150);

            // ✅ FIX: Better scroll event handling with proper scope
            const scrollHandler = () => {
                if (targetElement && $('#datePickerPopover').is(':visible')) {
                    clearTimeout(repositionTimer);
                    repositionTimer = setTimeout(() => {
                        positionPicker($(targetElement));
                    }, 10); // Reduced delay for smoother tracking
                }
            };

            // ✅ FIX: Attach to window scroll AND container scroll
            $(window).on('scroll.datePicker resize.datePicker', scrollHandler);

            // ✅ FIX: Attach to document canvas scroll (parent container)
            $('#documentCanvas').on('scroll.datePicker', scrollHandler);

            // ✅ FIX: Attach to all scrollable parents
            $element.parents().on('scroll.datePicker', scrollHandler);
        };

        // ✅ FIXED: Position picker with proper absolute positioning
        const positionPicker = ($element) => {
            // Check if element still exists in DOM
            if (!$element || !$element.length || !$element.is(':visible')) {
                closeDatePicker();
                return;
            }

            const rect = $element[0].getBoundingClientRect();
            const $picker = $('#datePickerPopover');

            // Check if element is visible in viewport
            if (rect.bottom < 0 || rect.top > window.innerHeight ||
                rect.right < 0 || rect.left > window.innerWidth) {
                closeDatePicker();
                return;
            }

            // ✅ FIX: Use fixed positioning relative to viewport
            const top = rect.bottom + 5; // 5px below the element
            const left = rect.left;

            // ✅ FIX: Ensure picker stays within viewport
            const pickerWidth = $picker.outerWidth() || 280;
            const pickerHeight = $picker.outerHeight() || 350;

            let finalLeft = left;
            let finalTop = top;

            // ✅ Adjust if picker goes off-screen horizontally
            if (left + pickerWidth > window.innerWidth) {
                finalLeft = window.innerWidth - pickerWidth - 10;
            }

            // ✅ Adjust if picker goes off-screen vertically (show above instead)
            if (top + pickerHeight > window.innerHeight) {
                finalTop = rect.top - pickerHeight - 5;

                // If still doesn't fit above, keep it below but adjust
                if (finalTop < 0) {
                    finalTop = Math.min(top, window.innerHeight - pickerHeight - 10);
                }
            }

            // ✅ Apply position with fixed positioning
            $picker.css({
                'position': 'fixed',
                'top': finalTop + 'px',
                'left': finalLeft + 'px',
                'z-index': '10000'
            });

            //console.log('📍 Picker positioned:', { top: finalTop, left: finalLeft });
        };

        // Close date picker
        const closeDatePicker = () => {
            $('#datePickerPopover').fadeOut(150);

            // ✅ FIX: Remove ALL scroll listeners properly
            $(window).off('scroll.datePicker resize.datePicker');
            $('#documentCanvas').off('scroll.datePicker');
            $('.page-container').off('scroll.datePicker');

            // ✅ Remove from all parents
            if (targetElement) {
                $(targetElement).parents().off('scroll.datePicker');
            }

            clearTimeout(repositionTimer);

            setTimeout(() => {
                targetElement = null;
                selectedDate = null;
            }, 150);
        };

        // Render calendar
        const renderCalendar = () => {
            const year = currentDate.getFullYear();
            const month = currentDate.getMonth();

            // Update month/year display
            const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

            $('#calendarMonthYear').text(`${monthNames[month]} ${year}`);

            // Get first day of month and number of days
            const firstDay = new Date(year, month, 1).getDay();
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const daysInPrevMonth = new Date(year, month, 0).getDate();

            // Clear calendar
            $('#calendarDays').empty();

            // Add previous month's trailing days
            for (let i = firstDay - 1; i >= 0; i--) {
                const day = daysInPrevMonth - i;
                $('#calendarDays').append(`
                <div class="calendar-day prev-month" data-prev="true" style="padding: 6px; text-align: center; color: #9ca3af; font-size: 12px; cursor: default;">
                    ${day}
                </div>
            `);
            }

            // Add current month's days
            const today = new Date();
            for (let day = 1; day <= daysInMonth; day++) {
                const date = new Date(year, month, day);
                const isToday = date.toDateString() === today.toDateString();
                const isSelected = selectedDate && date.toDateString() === selectedDate.toDateString();

                let style = 'padding: 6px; text-align: center; cursor: pointer; border-radius: 4px; transition: all 0.15s; font-size: 12px; color: #374151;';

                if (isToday && !isSelected) {
                    style += ' background: #dbeafe; color: #1e40af; font-weight: 600;';
                }

                if (isSelected) {
                    style += ' background: #3b82f6; color: white; font-weight: 600;';
                }

                $('#calendarDays').append(`
                <div class="calendar-day" data-date="${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}" 
                     style="${style}">
                    ${day}
                </div>
            `);
            }

            // Add hover effect
            $('#calendarDays').off('mouseenter.calendarDay').on('mouseenter.calendarDay', '.calendar-day:not(.prev-month)', function () {
                if (!$(this).css('background-color').includes('rgb(59, 130, 246)')) {
                    $(this).css('background', '#f3f4f6');
                }
            });

            $('#calendarDays').off('mouseleave.calendarDay').on('mouseleave.calendarDay', '.calendar-day:not(.prev-month)', function () {
                const dateStr = $(this).data('date');
                if (dateStr && selectedDate && dateStr === formatDate(selectedDate, 'YYYY-MM-DD')) {
                    $(this).css('background', '#3b82f6');
                } else {
                    const date = new Date(dateStr);
                    const today = new Date();
                    if (date.toDateString() === today.toDateString()) {
                        $(this).css('background', '#dbeafe');
                    } else {
                        $(this).css('background', 'transparent');
                    }
                }
            });
        };

        // Format date based on format string
        const formatDate = (date, format) => {
            if (!date) return '';

            const year = date.getFullYear();
            const month = date.getMonth() + 1;
            const day = date.getDate();

            const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const fullMonthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December'];

            switch (format) {
                case 'YYYY-MM-DD':
                    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                case 'MM/DD/YYYY':
                    return `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}/${year}`;
                case 'DD/MM/YYYY':
                    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
                case 'DD-MM-YYYY':
                    return `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year}`;
                case 'MMM DD, YYYY':
                    return `${monthNames[month - 1]} ${day}, ${year}`;
                case 'MMMM DD, YYYY':
                    return `${fullMonthNames[month - 1]} ${day}, ${year}`;
                default:
                    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            }
        };

        // Initialize event handlers
        const init = () => {
            //console.log('📅 DatePicker module initialized');

            // Previous month button
            $(document).off('click.prevMonth').on('click.prevMonth', '#btnPrevMonth', function (e) {
                e.stopPropagation();
                currentDate.setMonth(currentDate.getMonth() - 1);
                renderCalendar();
            });

            // Next month button
            $(document).off('click.nextMonth').on('click.nextMonth', '#btnNextMonth', function (e) {
                e.stopPropagation();
                currentDate.setMonth(currentDate.getMonth() + 1);
                renderCalendar();
            });

            // Day click
            $(document).off('click.calendarDay').on('click.calendarDay', '.calendar-day:not(.prev-month)', function (e) {
                e.stopPropagation();
                const dateStr = $(this).data('date');
                if (dateStr) {
                    selectedDate = new Date(dateStr + 'T00:00:00');

                    // Immediately apply and close
                    if (targetElement) {
                        const $element = $(targetElement);
                        const format = $element.data('date-format') || 'YYYY-MM-DD';
                        const formattedDate = formatDate(selectedDate, format);

                        // Update the date element
                        $element.find('.date-placeholder').text(formattedDate);

                        // Save state
                        setTimeout(() => {
                            if (typeof saveState === 'function') {
                                saveState();
                            }
                        }, 100);
                    }

                    closeDatePicker();
                }
            });

            // Clear button
            $(document).off('click.clearDate').on('click.clearDate', '#btnClearDate', function (e) {
                e.stopPropagation();
                if (targetElement) {
                    $(targetElement).find('.date-placeholder').text('Select date');
                    setTimeout(() => {
                        if (typeof saveState === 'function') {
                            saveState();
                        }
                    }, 100);
                }
                closeDatePicker();
            });

            // Now button
            $(document).off('click.nowDate').on('click.nowDate', '#btnNowDate', function (e) {
                e.stopPropagation();
                selectedDate = new Date();

                if (targetElement) {
                    const $element = $(targetElement);
                    const format = $element.data('date-format') || 'YYYY-MM-DD';
                    const formattedDate = formatDate(selectedDate, format);

                    $element.find('.date-placeholder').text(formattedDate);

                    setTimeout(() => {
                        if (typeof saveState === 'function') {
                            saveState();
                        }
                    }, 100);
                }

                closeDatePicker();
            });

            // Close when clicking outside
            $(document).off('click.closeDatePicker').on('click.closeDatePicker', function (e) {
                if (!$(e.target).closest('#datePickerPopover').length &&
                    !$(e.target).closest('.date-field').length) {
                    closeDatePicker();
                }
            });

            // Prevent picker from closing when clicking inside it
            $(document).off('click.datePickerPopover').on('click.datePickerPopover', '#datePickerPopover', function (e) {
                e.stopPropagation();
            });
        };

        return {
            init,
            open: openDatePicker,
            close: closeDatePicker
        };
    })();

    const ImageResizer = (() => {
        let isResizing = false;
        let currentHandle = null;
        let startX = 0;
        let startY = 0;
        let startWidth = 0;
        let startHeight = 0;
        let aspectRatio = 1;
        let $currentImage = null;
        let $currentElement = null;

        // Initialize resizing functionality
        const init = () => {
            //console.log('🖼️ ImageResizer initialized');

            // Add resize handles when image is selected
            $(document).on('click', '.doc-element[data-type="image"]', function (e) {
                const $element = $(this);
                if ($element.hasClass('selected')) {
                    addResizeHandles($element);
                }
            });

            // Remove handles when deselecting
            $(document).on('click', function (e) {
                if (!$(e.target).closest('.doc-element[data-type="image"]').length &&
                    !$(e.target).closest('.resize-handle').length) {
                    removeAllResizeHandles();
                }
            });

            // Handle mouse events for resizing
            $(document).on('mousedown', '.resize-handle', handleMouseDown);
        };

        // Add resize handles to selected image
        const addResizeHandles = ($element) => {
            const $img = $element.find('img');

            if (!$img.length || $img.attr('src') === '' || !$img.attr('src')) {
                return; // Don't add handles if no image is uploaded
            }

            // Remove existing handles first
            removeAllResizeHandles();

            // Create resize handles container
            const handles = `
            <div class="image-resize-container" style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; pointer-events: none; z-index: 100;">
                <!-- Corner handles -->
                <div class="resize-handle resize-handle-nw" data-direction="nw" style="position: absolute; top: -5px; left: -5px; width: 10px; height: 10px; background: #3b82f6; border: 2px solid white; border-radius: 50%; cursor: nw-resize; pointer-events: all; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
                <div class="resize-handle resize-handle-ne" data-direction="ne" style="position: absolute; top: -5px; right: -5px; width: 10px; height: 10px; background: #3b82f6; border: 2px solid white; border-radius: 50%; cursor: ne-resize; pointer-events: all; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
                <div class="resize-handle resize-handle-sw" data-direction="sw" style="position: absolute; bottom: -5px; left: -5px; width: 10px; height: 10px; background: #3b82f6; border: 2px solid white; border-radius: 50%; cursor: sw-resize; pointer-events: all; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
                <div class="resize-handle resize-handle-se" data-direction="se" style="position: absolute; bottom: -5px; right: -5px; width: 10px; height: 10px; background: #3b82f6; border: 2px solid white; border-radius: 50%; cursor: se-resize; pointer-events: all; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
                
                <!-- Edge handles -->
                <div class="resize-handle resize-handle-n" data-direction="n" style="position: absolute; top: -5px; left: 50%; transform: translateX(-50%); width: 10px; height: 10px; background: #3b82f6; border: 2px solid white; border-radius: 50%; cursor: n-resize; pointer-events: all; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
                <div class="resize-handle resize-handle-s" data-direction="s" style="position: absolute; bottom: -5px; left: 50%; transform: translateX(-50%); width: 10px; height: 10px; background: #3b82f6; border: 2px solid white; border-radius: 50%; cursor: s-resize; pointer-events: all; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
                <div class="resize-handle resize-handle-w" data-direction="w" style="position: absolute; top: 50%; left: -5px; transform: translateY(-50%); width: 10px; height: 10px; background: #3b82f6; border: 2px solid white; border-radius: 50%; cursor: w-resize; pointer-events: all; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
                <div class="resize-handle resize-handle-e" data-direction="e" style="position: absolute; top: 50%; right: -5px; transform: translateY(-50%); width: 10px; height: 10px; background: #3b82f6; border: 2px solid white; border-radius: 50%; cursor: e-resize; pointer-events: all; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
            </div>
        `;

            // Make the element position relative
            $element.css('position', 'relative');

            // Add handles
            $element.append(handles);

            //console.log('✅ Resize handles added');
        };

        // Remove all resize handles
        const removeAllResizeHandles = () => {
            $('.image-resize-container').remove();
        };

        // Handle mouse down on resize handle
        const handleMouseDown = (e) => {
            e.preventDefault();
            e.stopPropagation();

            isResizing = true;
            currentHandle = $(e.target).data('direction');

            $currentElement = $(e.target).closest('.doc-element');
            $currentImage = $currentElement.find('img');

            // Get starting dimensions
            startX = e.pageX;
            startY = e.pageY;
            startWidth = $currentImage.width();
            startHeight = $currentImage.height();

            // Calculate aspect ratio
            aspectRatio = startWidth / startHeight;

            // Add mouse move and up listeners
            $(document).on('mousemove', handleMouseMove);
            $(document).on('mouseup', handleMouseUp);

            // Add visual feedback
            $('body').css('cursor', $(e.target).css('cursor'));
            $currentElement.css('opacity', '0.8');
        };

        // Handle mouse move during resize
        const handleMouseMove = (e) => {
            if (!isResizing || !$currentImage) return;

            e.preventDefault();

            const deltaX = e.pageX - startX;
            const deltaY = e.pageY - startY;

            let newWidth = startWidth;
            let newHeight = startHeight;

            // Calculate new dimensions based on handle direction
            switch (currentHandle) {
                case 'se': // Southeast (bottom-right)
                    newWidth = startWidth + deltaX;
                    newHeight = startHeight + deltaY;
                    break;

                case 'sw': // Southwest (bottom-left)
                    newWidth = startWidth - deltaX;
                    newHeight = startHeight + deltaY;
                    break;

                case 'ne': // Northeast (top-right)
                    newWidth = startWidth + deltaX;
                    newHeight = startHeight - deltaY;
                    break;

                case 'nw': // Northwest (top-left)
                    newWidth = startWidth - deltaX;
                    newHeight = startHeight - deltaY;
                    break;

                case 'e': // East (right)
                    newWidth = startWidth + deltaX;
                    newHeight = newWidth / aspectRatio;
                    break;

                case 'w': // West (left)
                    newWidth = startWidth - deltaX;
                    newHeight = newWidth / aspectRatio;
                    break;

                case 's': // South (bottom)
                    newHeight = startHeight + deltaY;
                    newWidth = newHeight * aspectRatio;
                    break;

                case 'n': // North (top)
                    newHeight = startHeight - deltaY;
                    newWidth = newHeight * aspectRatio;
                    break;
            }

            // Apply minimum constraints
            const minWidth = 50;
            const minHeight = 50;

            if (newWidth < minWidth) newWidth = minWidth;
            if (newHeight < minHeight) newHeight = minHeight;

            // Apply maximum constraints (container width)
            const containerWidth = $currentElement.find('.element-content').width();
            if (newWidth > containerWidth) {
                newWidth = containerWidth;
                newHeight = newWidth / aspectRatio;
            }

            // For corner handles, maintain aspect ratio
            if (['nw', 'ne', 'sw', 'se'].includes(currentHandle)) {
                // Use the smaller dimension change to maintain aspect ratio
                const widthRatio = newWidth / startWidth;
                const heightRatio = newHeight / startHeight;

                if (Math.abs(widthRatio - 1) < Math.abs(heightRatio - 1)) {
                    newHeight = newWidth / aspectRatio;
                } else {
                    newWidth = newHeight * aspectRatio;
                }
            }

            // Apply new dimensions
            $currentImage.css({
                'width': Math.round(newWidth) + 'px',
                'height': Math.round(newHeight) + 'px',
                'max-width': 'none',
                'max-height': 'none'
            });

            // Update properties panel if visible
            if ($currentElement.hasClass('selected')) {
                $('#imageWidth').val(Math.round(newWidth));
                $('#imageHeight').val(Math.round(newHeight));
            }
        };

        // Handle mouse up - finish resizing
        const handleMouseUp = (e) => {
            if (!isResizing) return;

            isResizing = false;

            // Remove event listeners
            $(document).off('mousemove', handleMouseMove);
            $(document).off('mouseup', handleMouseUp);

            // Reset cursor and opacity
            $('body').css('cursor', '');
            if ($currentElement) {
                $currentElement.css('opacity', '1');
            }

            const finalWidth = $currentImage ? $currentImage.width() : 0;
            const finalHeight = $currentImage ? $currentImage.height() : 0;

            // Save state for undo/redo
            setTimeout(() => saveState(), 100);

            // Reset variables
            $currentImage = null;
            $currentElement = null;
            currentHandle = null;
        };

        // Public API
        return {
            init,
            addResizeHandles,
            removeAllResizeHandles
        };
    })();

    // Find and COMPLETELY REPLACE the SignatureInteraction module (around line 3700-3850):
    // Find the SignatureInteraction module (around line 5675) and REPLACE the init function:

    const SignatureInteraction = (() => {
        let isDragging = false;
        let isResizing = false;
        let draggedElement = null;
        let offsetX = 0;
        let offsetY = 0;
        let startX = 0;
        let startY = 0;
        let startWidth = 0;
        let startHeight = 0;
        let startLeft = 0;
        let startTop = 0;
        let resizeDirection = null;

        const init = () => {
            console.log('✅ SignatureInteraction module initialized');

            // ✅ CRITICAL FIX: Use event delegation from document instead of direct binding
            $(document).on('mousedown', '.resize-handle', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const $handle = $(this);
                const $element = $handle.closest('.doc-element');

                console.log('🎯 Resize handle clicked!', $handle.attr('class'));

                handleResizeStart.call($element[0], e, $handle);
                return false;
            });

            // ✅ Handle mousedown on fillable elements for dragging
            $(document).on('mousedown', '.doc-element[data-type="signature"], .doc-element[data-type="text-field"], .doc-element[data-type="date"], .doc-element[data-type="initials"], .doc-element[data-type="checkbox"]', function (e) {
                const $target = $(e.target);

                // ✅ PRIORITY 1: Ignore resize handles
                if ($target.hasClass('resize-handle') || $target.closest('.resize-handle').length) {
                    return; // Let the resize handle handler deal with it
                }

                // ✅ PRIORITY 2: Ignore toolbar clicks
                if ($target.closest('.element-toolbar-btn').length) {
                    return;
                }

                // ✅ PRIORITY 3: Start dragging
                e.preventDefault();
                e.stopPropagation();
                handleDragStart.call(this, e);
            });

            // Global mousemove
            $(document).on('mousemove.signatureInteraction', function (e) {
                if (isDragging) {
                    handleDragMove(e);
                } else if (isResizing) {
                    handleResizeMove(e);
                }
            });

            // Global mouseup
            $(document).on('mouseup.signatureInteraction', function (e) {
                if (isDragging) {
                    handleDragEnd(e);
                } else if (isResizing) {
                    handleResizeEnd(e);
                }
            });
        };

        // ✅ FIXED: handleResizeStart with proper parameter
        function handleResizeStart(e, $handle) {
            const $element = $(this);

            if (!$handle) {
                $handle = $(e.target).closest('.resize-handle');
            }

            isResizing = true;
            draggedElement = $element[0];

            // Determine direction
            if ($handle.hasClass('resize-handle-se')) resizeDirection = 'se';
            else if ($handle.hasClass('resize-handle-sw')) resizeDirection = 'sw';
            else if ($handle.hasClass('resize-handle-ne')) resizeDirection = 'ne';
            else if ($handle.hasClass('resize-handle-nw')) resizeDirection = 'nw';

            startX = e.clientX;
            startY = e.clientY;
            startWidth = $element.outerWidth();
            startHeight = $element.outerHeight();
            startLeft = parseInt($element.css('left')) || 0;
            startTop = parseInt($element.css('top')) || 0;

            $('body').css('user-select', 'none');
            $element.addClass('is-resizing');

            console.log('↔️ Resize started:', resizeDirection, { startWidth, startHeight });
        }

        // ... rest of the functions remain the same ...

        function handleDragStart(e) {
            const $element = $(this);
            isDragging = true;
            draggedElement = $element[0];

            const rect = $element[0].getBoundingClientRect();
            offsetX = e.clientX - rect.left;
            offsetY = e.clientY - rect.top;

            $element.addClass('is-dragging');
            $('body').css('user-select', 'none');
        }

        function handleDragMove(e) {
            if (!isDragging || !draggedElement) return;
            e.preventDefault();

            const $element = $(draggedElement);
            const $container = $element.parent();
            const containerRect = $container[0].getBoundingClientRect();

            let newLeft = e.clientX - containerRect.left - offsetX;
            let newTop = e.clientY - containerRect.top - offsetY;

            newLeft = Math.max(0, Math.min(newLeft, containerRect.width - $element.outerWidth()));
            newTop = Math.max(0, Math.min(newTop, containerRect.height - $element.outerHeight()));

            $element.css({ left: newLeft + 'px', top: newTop + 'px' });
        }

        function handleDragEnd(e) {
            if (!isDragging) return;
            $(draggedElement).removeClass('is-dragging');
            $('body').css('user-select', '');

            setTimeout(() => saveState && saveState(), 100);

            isDragging = false;
            draggedElement = null;
        }

        function handleResizeMove(e) {
            if (!isResizing || !draggedElement) return;
            e.preventDefault();

            const $element = $(draggedElement);
            const elementType = $element.data('type');
            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;

            let newWidth = startWidth;
            let newHeight = startHeight;
            let newLeft = startLeft;
            let newTop = startTop;

            switch (resizeDirection) {
                case 'se':
                    newWidth = startWidth + deltaX;
                    newHeight = startHeight + deltaY;
                    break;
                case 'sw':
                    newWidth = startWidth - deltaX;
                    newHeight = startHeight + deltaY;
                    newLeft = startLeft + deltaX;
                    break;
                case 'ne':
                    newWidth = startWidth + deltaX;
                    newHeight = startHeight - deltaY;
                    newTop = startTop + deltaY;
                    break;
                case 'nw':
                    newWidth = startWidth - deltaX;
                    newHeight = startHeight - deltaY;
                    newLeft = startLeft + deltaX;
                    newTop = startTop + deltaY;
                    break;
            }

            // ✅ UPDATED: Much more flexible minimum constraints
            let minWidth = 50;  // Reduced from 100
            let minHeight = 20; // Reduced from 35-40

            if (elementType === 'signature' || elementType === 'initials') {
                minWidth = 80;   // Reduced from 120
                minHeight = 40;  // Reduced from 60
            } else if (elementType === 'text-field' || elementType === 'date') {
                minWidth = 100;  // Reduced from 150
                minHeight = 20;  // ✅ CRITICAL: Changed from 35 to 20 for more flexibility
            } else if (elementType === 'checkbox') {
                minWidth = 20;   // Reduced from 30
                minHeight = 20;  // Reduced from 30
                const size = Math.max(newWidth, newHeight);
                newWidth = size;
                newHeight = size;
            }

            newWidth = Math.max(minWidth, newWidth);
            newHeight = Math.max(minHeight, newHeight);

            // Prevent negative positions
            if (newLeft < 0) {
                newWidth += newLeft;
                newLeft = 0;
            }
            if (newTop < 0) {
                newHeight += newTop;
                newTop = 0;
            }

            // Apply new dimensions
            const cssUpdate = {
                width: newWidth + 'px',
                left: newLeft + 'px',
                top: newTop + 'px'
            };

            // Set height for all fillable elements
            if (['signature', 'text-field', 'date', 'initials', 'checkbox'].includes(elementType)) {
                cssUpdate.height = newHeight + 'px';
                // ✅ REMOVED: Don't set minHeight in CSS to allow full flexibility
                // cssUpdate.minHeight = minHeight + 'px';
            }

            $element.css(cssUpdate);

            console.log('↔️ Resizing:', { newWidth, newHeight, minHeight, newLeft, newTop });
        }

        function handleResizeEnd(e) {
            if (!isResizing) return;

            $(draggedElement).removeClass('is-resizing');
            $('body').css('user-select', '');

            console.log('✅ Resize ended');

            setTimeout(() => saveState && saveState(), 100);

            isResizing = false;
            draggedElement = null;
            resizeDirection = null;
        }

        return { init };
    })();

    // ✅ UPDATED: Load text field properties with recipient list
    // ✅ UPDATED: Load text field properties with auto-linking check
    const loadTextFieldProperties = (element) => {
        const $element = $(element);
        const signerEmail = $element.data('signer') || '';
        const required = $element.data('required') === 'true' || $element.data('required') === true;
        const placeholder = $element.find('.textfield-placeholder').text() || 'Enter value';

        // ✅ Get custom values
        let customValues = $element.data('custom-values');

        if (!customValues || !Array.isArray(customValues)) {
            const customValuesAttr = $element.attr('data-custom-values');

            if (customValuesAttr && customValuesAttr !== 'undefined') {
                try {
                    customValues = JSON.parse(customValuesAttr);

                    if (Array.isArray(customValues)) {
                        $element.data('custom-values', customValues);
                    } else {
                        customValues = [];
                    }
                } catch (e) {
                    console.error('❌ Failed to parse custom-values:', e);
                    customValues = [];
                }
            } else {
                customValues = [];
            }
        }

        // ✅ NEW: If custom fields exist but no signer or signer is not primary, auto-link to primary
        if (customValues.length > 0) {
            const primaryEmail = window.RecipientsModule?.getPrimaryEmail();

            if (primaryEmail && signerEmail !== primaryEmail) {
                console.log('🔄 Auto-linking existing text field to primary recipient');
                $element.data('signer', primaryEmail);
                $element.attr('data-signer', primaryEmail);

                // Update label
                const recipients = window.RecipientsModule.getRecipients();
                const primaryRecipient = recipients.find(r => r.Email === primaryEmail);
                if (primaryRecipient) {
                    $element.find('.textfield-label').text(primaryRecipient.Name || primaryEmail);
                }
            }
        }

        // Populate dropdown from recipients
        populateTextFieldRecipientDropdown();

        // Update dropdown with correct signer (potentially updated above)
        const finalSigner = $element.data('signer') || signerEmail;
        $('#textFieldSigner').val(finalSigner);

        // Update status badges
        updateTextFieldStatusBadges(finalSigner);

        // Update placeholder
        if (customValues.length === 0) {
            $('#textFieldPlaceholder').val(placeholder);
        } else {
            $('#textFieldPlaceholder').val('');
        }

        // Update checkbox
        $('#textFieldRequired').prop('checked', required);

        // Load linked fields UI
        $('#linkedFieldsList').empty();

        if (customValues.length > 0) {
            $('#emptyLinkedFieldsState').hide();
            $('#linkedFieldsList').css('display', 'flex');

            customValues.forEach(fieldValue => {
                const fieldLabel = getFieldLabelFromValue(fieldValue);
                const badgeHtml = `
                <div class="linked-field-badge" data-field-value="${fieldValue}"
                     style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; 
                            background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; 
                            font-size: 12px; color: #1e40af; font-weight: 500;">
                    <span style="display: flex; align-items: center; gap: 4px;">
                        <i class="fas fa-link" style="font-size: 10px;"></i>
                        ${fieldLabel}
                    </span>
                    <button class="remove-linked-field" title="Remove" type="button"
                            style="background: transparent; border: none; color: #1e40af; 
                                   font-size: 18px; line-height: 1; cursor: pointer; padding: 0; 
                                   width: 20px; height: 20px; display: flex; align-items: center; 
                                   justify-content: center; border-radius: 50%; transition: all 0.2s;">×</button>
                </div>
            `;
                $('#linkedFieldsList').append(badgeHtml);
            });
        } else {
            $('#linkedFieldsList').hide();
            $('#emptyLinkedFieldsState').show();
        }

        // Update signer label
        updateTextFieldLabel(finalSigner);

        // Update required badge
        if (required) {
            $element.find('.required-badge').show();
        } else {
            $element.find('.required-badge').hide();
        }
    };

    // ✅ NEW: Populate text field dropdown from recipient list
    const populateTextFieldRecipientDropdown = () => {
        const $dropdown = $('#textFieldSigner');

        // Clear existing options
        $dropdown.empty();

        // Add default option
        $dropdown.append('<option value="">-- Select Recipient --</option>');

        // Get recipients from RecipientsModule
        if (window.RecipientsModule && typeof window.RecipientsModule.getRecipients === 'function') {
            const recipients = window.RecipientsModule.getRecipients();

            if (recipients && recipients.length > 0) {
                console.log('✅ Populating text field dropdown with', recipients.length, 'recipients');

                recipients.forEach(recipient => {
                    const displayName = recipient.Name || recipient.Email;
                    const email = recipient.Email || '';

                    $dropdown.append(`
                    <option value="${email}" 
                            data-name="${displayName}"
                            data-email="${email}">
                        ${displayName} (${email})
                    </option>
                `);
                });
            } else {
                console.warn('⚠️ No recipients found');
                $dropdown.append('<option value="" disabled>No recipients added yet</option>');
            }
        } else {
            console.error('❌ RecipientsModule not available');
            $dropdown.append('<option value="" disabled>Recipient module not loaded</option>');
        }
    };

    // ✅ ADD: Helper function to get field label
    const getFieldLabelFromValue = (fieldValue) => {
        const fieldMap = {
            'user.fullName': 'Full Name',
            'user.firstName': 'First Name',
            'user.lastName': 'Last Name',
            'user.email': 'Email',
            'user.userName': 'Username',
            'user.phone': 'Phone',
            'user.department': 'Department'
        };

        return fieldMap[fieldValue] || fieldValue;
    };

    // ✅ NEW: Update text field label based on signer
    // ✅ UPDATED: Update text field label based on signer email
    const updateTextFieldLabel = (signerEmail) => {
        if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

        let labelText = 'Contact';

        // Get recipient from RecipientsModule
        if (window.RecipientsModule && window.RecipientsModule.getRecipients) {
            const recipients = window.RecipientsModule.getRecipients();
            const recipient = recipients.find(r => r.Email === signerEmail);

            if (recipient) {
                labelText = recipient.Name || recipient.Email;
                console.log('✅ Updated text field label with recipient name:', labelText);
            }
        }

        $(selectedElement).find('.textfield-label').text(labelText);
    };

    // Load date properties
    const loadDateProperties = (element) => {
        const $element = $(element);
        const signer = $element.data('signer') || 'contact';
        const required = $element.data('required') === 'true' || $element.data('required') === true;
        const placeholder = $element.find('.date-placeholder').text() || 'Select date';
        const dateFormat = $element.data('date-format') || 'YYYY-MM-DD';
        const availableDates = $element.data('available-dates') || 'any';

        // Update dropdown
        $('#dateSigner').val(signer);

        // Update placeholder
        $('#datePlaceholder').val(placeholder);

        // Update date format
        $('#dateFormat').val(dateFormat);

        // Update available dates
        $('#availableDates').val(availableDates);

        // Update checkbox
        $('#dateRequired').prop('checked', required);

        // Update signer label preview
        updateDateLabel(signer);

        // Update required badge visibility
        if (required) {
            $element.find('.required-badge').show();
        } else {
            $element.find('.required-badge').hide();
        }
    };

    // Load initials properties
    const loadInitialsProperties = (element) => {
        const $element = $(element);
        const signer = $element.data('signer') || 'contact';
        const required = $element.data('required') === 'true' || $element.data('required') === true;
        const placeholder = $element.find('.initials-placeholder').text() || 'Initials';

        // Update dropdown
        $('#initialsSigner').val(signer);

        // Update placeholder
        $('#initialsPlaceholder').val(placeholder);

        // Update checkbox
        $('#initialsRequired').prop('checked', required);

        // Update signer label preview
        updateInitialsLabel(signer);

        // Update required badge SignatureInteraction
        if (required) {
            $element.find('.required-badge').show();
        } else {
            $element.find('.required-badge').hide();
        }
    };

    // Load checkbox properties
    // Load checkbox properties
    const loadCheckboxProperties = (element) => {
        const $element = $(element);
        const signer = $element.data('signer') || 'contact';
        const required = $element.data('required') === 'true' || $element.data('required') === true;
        const preChecked = $element.data('pre-checked') === 'true' || $element.data('pre-checked') === true;

        // Update dropdown
        $('#checkboxSigner').val(signer);

        // Update checkboxes
        $('#checkboxRequired').prop('checked', required);
        $('#checkboxPreChecked').prop('checked', preChecked);

        // Update visual state
        const $icon = $element.find('.checkbox-icon');
        if (preChecked) {
            $icon.show();
        } else {
            $icon.hide();
        }
    };

    // Update initials label based on signer
    const updateInitialsLabel = (signer) => {
        if (!selectedElement || $(selectedElement).data('type') !== 'initials') return;

        const signerLabels = {
            'contact': 'Contact',
            'sender': 'Sender',
            'custom': 'Custom User'
        };

        const label = signerLabels[signer] || 'Contact';
        $(selectedElement).find('.initials-label').text(label);
    };

    // Update date label based on signer
    const updateDateLabel = (signer) => {
        if (!selectedElement || $(selectedElement).data('type') !== 'date') return;

        const signerLabels = {
            'contact': 'Contact',
            'sender': 'Sender',
            'custom': 'Custom User'
        };

        const label = signerLabels[signer] || 'Contact';
        $(selectedElement).find('.date-label').text(label);
    };

    // Show delete folder confirmation modal
    // Show delete folder confirmation modal
    function showDeleteFolderConfirmation(folderName) {
        const modalHtml = `
        <div id="deleteFolderModal" class="modal" style="display: flex;">
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; padding: 20px; border-bottom: 1px solid #e5e7eb;">
                    <h3 style="margin: 0; font-size: 18px; font-weight: 600;">Delete Folder</h3>
                    <button class="btn-close-delete-modal" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #6b7280;">&times;</button>
                </div>
                <div class="modal-body" style="padding: 20px;">
                    <p style="margin: 0 0 20px 0; color: #374151;">
                        Are you sure you want to delete the folder <strong>"${folderName}"</strong>? 
                        ${currentStorage === 'media' ? 'All files in this folder will also be deleted.' : 'This action cannot be undone.'}
                    </p>
                    <div style="display: flex; justify-content: flex-end; gap: 10px;">
                        <button class="btn-cancel-delete btn-secondary" style="padding: 10px 20px;">Cancel</button>
                        <button class="btn-confirm-delete btn-danger" data-folder-name="${folderName}" style="padding: 10px 20px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer;">Delete</button>
                    </div>
                </div>
            </div>
        </div>
    `;

        // Remove any existing modal
        $('#deleteFolderModal').remove();

        // Append new modal to body
        $('body').append(modalHtml);

        // Close modal handlers
        $(document).off('click.closeDeleteModal').on('click.closeDeleteModal', '.btn-close-delete-modal, .btn-cancel-delete', function () {
            $('#deleteFolderModal').fadeOut(200, function () {
                $(this).remove();
            });
        });

        // Confirm delete handler
        $(document).off('click.confirmDelete').on('click.confirmDelete', '.btn-confirm-delete', async function () {
            const folderToDelete = $(this).data('folder-name');

            // Close modal
            $('#deleteFolderModal').fadeOut(200, function () {
                $(this).remove();
            });

            // Delete the folder
            await MediaStorage.deleteFolder(folderToDelete);
        });

        // Close on background click
        $(document).off('click.deleteModalOverlay').on('click.deleteModalOverlay', '#deleteFolderModal', function (e) {
            if ($(e.target).is('#deleteFolderModal')) {
                $(this).fadeOut(200, function () {
                    $(this).remove();
                });
            }
        });
    }

    // Add these functions after the showDeleteFolderConfirmation function (around line 2400)

    // Show rename file modal
    function showRenameFileModal(fileUrl, currentName) {
        const nameWithoutExtension = currentName.substring(0, currentName.lastIndexOf('.'));
        const extension = currentName.substring(currentName.lastIndexOf('.'));

        const modalHtml = `
        <div id="renameFileModal" class="modal" style="display: flex;">
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; padding: 20px; border-bottom: 1px solid #e5e7eb;">
                    <h3 style="margin: 0; font-size: 18px; font-weight: 600;">Rename File</h3>
                    <button class="btn-close-rename-modal" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #6b7280;">&times;</button>
                </div>
                <div class="modal-body" style="padding: 20px;">
                    <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">New file name:</label>
                    <input type="text" id="newFileNameInput" value="${nameWithoutExtension}" 
                           style="width: 100%; padding: 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px; margin-bottom: 5px;">
                    <p style="margin: 0; font-size: 12px; color: #6b7280;">Extension: ${extension}</p>
                    <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px;">
                        <button class="btn-cancel-rename btn-secondary" style="padding: 10px 20px;">Cancel</button>
                        <button class="btn-confirm-rename btn-primary" data-file-url="${fileUrl}" data-extension="${extension}" style="padding: 10px 20px;">Rename</button>
                    </div>
                </div>
            </div>
        </div>
    `;

        $('#renameFileModal').remove();
        $('body').append(modalHtml);

        // Focus input and select text
        setTimeout(() => $('#newFileNameInput').focus().select(), 100);

        // Close handlers
        $(document).off('click.closeRenameModal').on('click.closeRenameModal', '.btn-close-rename-modal, .btn-cancel-rename', function () {
            $('#renameFileModal').fadeOut(200, function () {
                $(this).remove();
            });
        });

        // Confirm rename
        $(document).off('click.confirmRename').on('click.confirmRename', '.btn-confirm-rename', async function () {
            const fileUrl = $(this).data('file-url');
            const extension = $(this).data('extension');
            const newName = $('#newFileNameInput').val().trim() + extension;

            if (!newName || newName === extension) {
                alert('Please enter a valid file name');
                return;
            }

            $('#renameFileModal').fadeOut(200, function () {
                $(this).remove();
            });

            await MediaStorage.renameFile(fileUrl, newName);
        });

        // Enter key to rename
        $(document).off('keypress.renameFile').on('keypress.renameFile', '#newFileNameInput', function (e) {
            if (e.which === 13) {
                $('.btn-confirm-rename').click();
            }
        });
    }

    // Show move file modal
    async function showMoveFileModal(fileUrl, fileName, currentFolderName) {
        try {
            // Fetch all folders
            const response = await fetch('/api/media/folders');
            if (!response.ok) throw new Error('Failed to load folders');

            const folders = await response.json();
            const otherFolders = folders.filter(f =>
                f.name !== 'All' &&
                f.name !== 'all' &&
                f.name !== currentFolderName
            );

            if (otherFolders.length === 0) {
                alert('No other folders available. Please create a folder first.');
                return;
            }

            let folderOptions = '';
            otherFolders.forEach(folder => {
                folderOptions += `<option value="${folder.name}">${folder.name}</option>`;
            });

            const modalHtml = `
            <div id="moveFileModal" class="modal" style="display: flex;">
                <div class="modal-content" style="max-width: 500px;">
                    <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; padding: 20px; border-bottom: 1px solid #e5e7eb;">
                        <h3 style="margin: 0; font-size: 18px; font-weight: 600;">Move File</h3>
                        <button class="btn-close-move-modal" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #6b7280;">&times;</button>
                    </div>
                    <div class="modal-body" style="padding: 20px;">
                        <p style="margin: 0 0 15px 0; color: #374151;">Move <strong>"${fileName}"</strong> from <strong>"${currentFolderName}"</strong> to:</p>
                        <select id="targetFolderSelect" style="width: 100%; padding: 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px; margin-bottom: 20px;">
                            ${folderOptions}
                        </select>
                        <div style="display: flex; justify-content: flex-end; gap: 10px;">
                            <button class="btn-cancel-move btn-secondary" style="padding: 10px 20px;">Cancel</button>
                            <button class="btn-confirm-move btn-primary" data-file-url="${fileUrl}" data-file-name="${fileName}" data-current-folder="${currentFolderName}" style="padding: 10px 20px;">Move</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

            $('#moveFileModal').remove();
            $('body').append(modalHtml);

            // Close handlers
            $(document).off('click.closeMoveModal').on('click.closeMoveModal', '.btn-close-move-modal, .btn-cancel-move', function () {
                $('#moveFileModal').fadeOut(200, function () {
                    $(this).remove();
                });
            });

            // Confirm move
            $(document).off('click.confirmMove').on('click.confirmMove', '.btn-confirm-move', async function () {
                const fileUrl = $(this).data('file-url');
                const fileName = $(this).data('file-name');
                const currentFolderName = $(this).data('current-folder');
                const targetFolder = $('#targetFolderSelect').val();

                $('#moveFileModal').fadeOut(200, function () {
                    $(this).remove();
                });

                await MediaStorage.moveFile(fileUrl, fileName, currentFolderName, targetFolder);
            });

        } catch (error) {
            console.error('❌ Error showing move modal:', error);
            alert('Failed to load folders');
        }
    }

    // Show delete file confirmation
    function showDeleteFileConfirmation(fileUrl, fileName) {
        const modalHtml = `
        <div id="deleteFileModal" class="modal" style="display: flex;">
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header" style="display: flex; justify-content: space-between; align-items: center; padding: 20px; border-bottom: 1px solid #e5e7eb;">
                    <h3 style="margin: 0; font-size: 18px; font-weight: 600;">Move to Trash</h3>
                    <button class="btn-close-delete-file-modal" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #6b7280;">&times;</button>
                </div>
                <div class="modal-body" style="padding: 20px;">
                    <p style="margin: 0 0 20px 0; color: #374151;">
                        Are you sure you want to move <strong>"${fileName}"</strong> to trash? This action cannot be undone.
                    </p>
                    <div style="display: flex; justify-content: flex-end; gap: 10px;">
                        <button class="btn-cancel-delete-file btn-secondary" style="padding: 10px 20px;">Cancel</button>
                        <button class="btn-confirm-delete-file btn-danger" data-file-url="${fileUrl}" data-file-name="${fileName}" style="padding: 10px 20px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer;">Move to Trash</button>
                    </div>
                </div>
            </div>
        </div>
    `;

        $('#deleteFileModal').remove();
        $('body').append(modalHtml);

        // Close handlers
        $(document).off('click.closeDeleteFileModal').on('click.closeDeleteFileModal', '.btn-close-delete-file-modal, .btn-cancel-delete-file', function () {
            $('#deleteFileModal').fadeOut(200, function () {
                $(this).remove();
            });
        });

        // Confirm delete
        $(document).off('click.confirmDeleteFile').on('click.confirmDeleteFile', '.btn-confirm-delete-file', async function () {
            const fileUrl = $(this).data('file-url');
            const fileName = $(this).data('file-name');

            $('#deleteFileModal').fadeOut(200, function () {
                $(this).remove();
            });

            await MediaStorage.deleteFile(fileUrl, fileName);
        });
    }

    // ✅ Initialize Media Storage when document is ready
    $(document).ready(() => {
        TemplateDesigner.init();
        MediaStorage.init();
        ImageResizer.init();
        SignatureInteraction.init();
        DatePicker.init(); // ✅ ADD THIS LINE
        //console.log('✅ Media Storage initialized');
    });

    // ✅ UPDATED: Load video properties with padding and margin
    const loadVideoProperties = (element) => {
        const $content = $(element).find('.element-content');
        const $video = $content.find('iframe, video');

        if ($video.length) {
            const videoUrl = $video.is('iframe') ? $video.attr('src') : $video.find('source').attr('src');
            $('#videoUrl').val(videoUrl || '');

            const bgColor = $content.css('background-color');
            $('#videoBgColor').val(rgbToHex(bgColor));

            const height = $video.css('height');
            const width = $video.css('width');
            $('#videoHeight').val(parseInt(height) || '');
            $('#videoWidth').val(parseInt(width) || '');
        } else {
            $('#videoUrl').val('');
            $('#videoHeight').val('');
            $('#videoWidth').val('');
            const bgColor = $content.css('background-color');
            $('#videoBgColor').val(rgbToHex(bgColor));
        }

        // ✅ NEW: Load padding values
        $('#videoPaddingTop').val(parseInt($content.css('padding-top')) || 0);
        $('#videoPaddingRight').val(parseInt($content.css('padding-right')) || 0);
        $('#videoPaddingBottom').val(parseInt($content.css('padding-bottom')) || 0);
        $('#videoPaddingLeft').val(parseInt($content.css('padding-left')) || 0);

        // ✅ NEW: Load margin values
        $('#videoMarginTop').val(parseInt($content.css('margin-top')) || 0);
        $('#videoMarginRight').val(parseInt($content.css('margin-right')) || 0);
        $('#videoMarginBottom').val(parseInt($content.css('margin-bottom')) || 0);
        $('#videoMarginLeft').val(parseInt($content.css('margin-left')) || 0);
    };

    // ✅ NEW: Extract video ID from URL
    const extractVideoId = (url) => {
        if (!url) return null;

        // YouTube
        let match = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
        if (match) return { platform: 'youtube', id: match[1] };

        // Vimeo
        match = url.match(/vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/([^\/]*)\/videos\/|album\/(\d+)\/video\/|)(\d+)(?:$|\/|\?)/);
        if (match) return { platform: 'vimeo', id: match[3] };

        // Dailymotion
        match = url.match(/dailymotion\.com\/video\/([^_]+)/);
        if (match) return { platform: 'dailymotion', id: match[1] };

        // Wistia
        match = url.match(/wistia\.com\/medias\/([a-z0-9]+)/);
        if (match) return { platform: 'wistia', id: match[1] };

        // Vidyard
        match = url.match(/vidyard\.com\/watch\/([a-zA-Z0-9]+)/);
        if (match) return { platform: 'vidyard', id: match[1] };

        // Loom
        match = url.match(/loom\.com\/share\/([a-z0-9]+)/);
        if (match) return { platform: 'loom', id: match[1] };

        return null;
    };

    // ✅ NEW: Load signature properties
    // ✅ UPDATED: Load signature properties with dynamic status badges
    const loadSignatureProperties = (element) => {
        const $element = $(element);
        const signerEmail = $element.data('signer') || '';
        const showName = $element.data('show-name') !== false;
        const placeholder = $element.find('.signature-placeholder').text() || 'Signature';

        // Update dropdown
        $('#signatureSigner').val(signerEmail);

        // Update placeholder
        $('#signaturePlaceholder').val(placeholder);

        // Update checkbox
        $('#signatureShowName').prop('checked', showName);

        // ✅ NEW: Update status badges dynamically
        updateSignatureStatusBadges(signerEmail);
    };

    // ✅ NEW: Function to update status badges based on selected recipient
    const updateSignatureStatusBadges = (signerEmail) => {
        // Get recipients from RecipientsModule
        const recipients = window.RecipientsModule?.getRecipients() || [];

        // Find the selected recipient by email
        const selectedRecipient = recipients.find(r => r.Email === signerEmail);

        // Get the container for status badges
        const $badgesContainer = $('.signature-status-badges');

        // Clear existing badges
        $badgesContainer.empty();

        if (!selectedRecipient) {
            // No recipient selected - show default "Contact" badge
            $badgesContainer.html(`
            <span class="status-badge status-contact" style="padding: 2px 8px; background: #f3f4f6; border: 1px solid #d1d5db; border-radius: 10px; font-size: 11px; color: #6b7280; font-weight: 500; margin-left: 8px;">
                Contact
            </span>
        `);
            return;
        }

        // ✅ Check if this recipient is primary
        const isPrimary = selectedRecipient.IsPrimary === true ||
            selectedRecipient.Email === window.RecipientsModule.getPrimaryEmail?.();

        // Build badges HTML
        let badgesHtml = '';

        if (isPrimary) {
            badgesHtml += `
            <span class="status-badge status-primary" style="padding: 2px 8px; background: #f3f4f6; border: 1px solid #d1d5db; border-radius: 10px; font-size: 11px; color: #6b7280; font-weight: 500; margin-left: 8px;">
                Primary
            </span>
        `;
        }

        // All recipients are signers
        badgesHtml += `
        <span class="status-badge status-signer" style="padding: 2px 8px; background: #fef3c7; border: 1px solid #fde68a; border-radius: 10px; font-size: 11px; color: #92400e; font-weight: 500; margin-left: 8px;">
            Signer
        </span>
    `;

        // Apply badges
        $badgesContainer.html(badgesHtml);

        //console.log('✅ Status badges updated:', { signerEmail, isPrimary });
    };

    // ✅ NEW: Function to update text field status badges
    const updateTextFieldStatusBadges = (signerEmail) => {
        // Get recipients from RecipientsModule
        const recipients = window.RecipientsModule?.getRecipients() || [];

        // Find the selected recipient by email
        const selectedRecipient = recipients.find(r => r.Email === signerEmail);

        // Get the container for status badges
        const $badgesContainer = $('.textfield-status-badges');

        // Clear existing badges
        $badgesContainer.empty();

        if (!selectedRecipient) {
            // No recipient selected - show default "Contact" badge
            $badgesContainer.html(`
            <span class="status-badge status-contact" style="padding: 2px 8px; background: #f3f4f6; border: 1px solid #d1d5db; border-radius: 10px; font-size: 11px; color: #6b7280; font-weight: 500;">
                Contact
            </span>
        `);
            return;
        }

        // ✅ Check if this recipient is primary
        const isPrimary = selectedRecipient.IsPrimary === true ||
            selectedRecipient.Email === window.RecipientsModule.getPrimaryEmail?.();

        // Build badges HTML
        let badgesHtml = '';

        if (isPrimary) {
            badgesHtml += `
            <span class="status-badge status-primary" style="padding: 2px 8px; background: #dbeafe; border: 1px solid #93c5fd; border-radius: 10px; font-size: 11px; color: #1e40af; font-weight: 500;">
                Primary
            </span>
        `;
        }

        // All recipients are signers
        badgesHtml += `
        <span class="status-badge status-signer" style="padding: 2px 8px; background: #fef3c7; border: 1px solid #fde68a; border-radius: 10px; font-size: 11px; color: #92400e; font-weight: 500;">
            Signer
        </span>
    `;

        // Apply badges
        $badgesContainer.html(badgesHtml);

        console.log('✅ Text field status badges updated:', { signerEmail, isPrimary });
    };

    // ✅ NEW: Update signer label in the element
    const updateSignerLabel = (signerEmail) => {
        if (!selectedElement || $(selectedElement).data('type') !== 'signature') return;

        // Get the CURRENT label text first
        const $element = $(selectedElement);
        const currentLabel = $element.find('.signature-label').text();

        // If label already has a recipient name (not generic "Contact"), keep it
        const genericLabels = ['Contact', 'Sender', 'Primary', 'Signer', 'Custom User'];
        if (currentLabel && !genericLabels.includes(currentLabel.trim())) {
            // Already has a specific recipient name - PRESERVE IT
            return;
        }

        // Try to find recipient by email from RecipientsModule
        if (window.RecipientsModule && window.RecipientsModule.getRecipients) {
            const recipients = window.RecipientsModule.getRecipients();
            const recipient = recipients.find(r => r.Email === signerEmail);

            if (recipient) {
                $element.find('.signature-label').text(recipient.Name);
                //console.log('Updated label with recipient name:', recipient.Name);
                return;
            }
        }

        // Fallback: Get from dropdown option
        const selectedOption = $('#signatureSigner').find(`option[value="${signerEmail}"]`);
        if (selectedOption.length) {
            const recipientName = selectedOption.data('name') || selectedOption.text();

            // Only update if we got a valid name
            if (recipientName && recipientName !== '-- Select Recipient --') {
                $element.find('.signature-label').text(recipientName);
                //console.log('Updated label from dropdown:', recipientName);
                return;
            }
        }

        // LAST RESORT: Only set to "Contact" if we have NO other information
        //console.log('⚠️ No recipient found, keeping current or defaulting to Contact');
        if (!currentLabel || currentLabel.trim() === '') {
            $element.find('.signature-label').text('Contact');
        }
    };

    // ✅ NEW: Get embed URL for video platform
    const getEmbedUrl = (videoInfo) => {
        if (!videoInfo) return null;

        const { platform, id } = videoInfo;

        switch (platform) {
            case 'youtube':
                return `https://www.youtube.com/embed/${id}`;
            case 'vimeo':
                return `https://player.vimeo.com/video/${id}`;
            case 'dailymotion':
                return `https://www.dailymotion.com/embed/video/${id}`;
            case 'wistia':
                return `https://fast.wistia.net/embed/iframe/${id}`;
            case 'vidyard':
                return `https://play.vidyard.com/${id}`;
            case 'loom':
                return `https://www.loom.com/embed/${id}`;
            default:
                return null;
        }
    };

    // ✅ COMPLETE FIX: Video URL handler (Replace lines 2866-2888)
    $(document).off('change.videoUrl keydown.videoUrl keypress.videoUrl submit.videoUrl')
        .on('keydown.videoUrl', '#videoUrl', function (e) {
            // Intercept Enter key BEFORE any browser default action
            if (e.which === 13 || e.keyCode === 13) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();

                const videoUrl = $(this).val().trim();

                // Use setTimeout to break out of the current event loop
                setTimeout(() => {
                    if (videoUrl) {
                        processVideoUrlSafely(videoUrl);
                    }
                }, 0);

                return false;
            }
        })
        .on('change.videoUrl', '#videoUrl', function (e) {
            e.preventDefault();
            const videoUrl = $(this).val().trim();

            if (videoUrl) {
                // Use setTimeout here too for consistency
                setTimeout(() => {
                    processVideoUrlSafely(videoUrl);
                }, 0);
            }
        });

    // ✅ NEW: Safe video URL processor with error handling
    function processVideoUrlSafely(videoUrl) {
        try {
            if (!selectedElement || $(selectedElement).data('type') !== 'video') {
                console.warn('No video element selected');
                return;
            }

            const $element = $(selectedElement).find('.element-content');
            const videoInfo = extractVideoId(videoUrl);

            if (videoInfo) {
                const embedUrl = getEmbedUrl(videoInfo);

                // Clear existing content first
                $element.empty();

                // Create iframe without triggering permission checks
                const iframe = document.createElement('iframe');
                iframe.src = embedUrl;
                iframe.style.width = '100%';
                iframe.style.maxWidth = '100%';
                iframe.style.height = '100%';
                iframe.style.border = 'none';
                iframe.style.borderRadius = '6px';
                iframe.style.display = 'block';
                iframe.setAttribute('allowfullscreen', '');
                iframe.setAttribute('loading', 'lazy'); // Prevent immediate load

                // Append to DOM
                $element.append(iframe);

                // Save state after DOM update
                setTimeout(() => saveState(), 100);

                //console.log('✅ Video embedded successfully:', embedUrl);
            } else {
                showVideoError('Unsupported video URL. Please use YouTube, Vimeo, Dailymotion, Wistia, Vidyard, or Loom.');
            }
        } catch (error) {
            console.error('❌ Error processing video URL:', error);
            showVideoError('Failed to embed video. Please try again.');
        }
    }

    // ✅ NEW: Show video error message
    function showVideoError(message) {
        if (typeof toastr !== 'undefined') {
            toastr.error(message);
        } else {
            alert(message);
        }
    }

    // ✅ NEW: Video background color change handler
    $(document).on('change', '#videoBgColor', function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'video') return;

        const bgColor = $(this).val();
        $(selectedElement).find('.element-content').css('background-color', bgColor);

        setTimeout(() => saveState(), 100);
    });

    // ✅ FIXED: Video dimensions change handler with container width constraint
    // ✅ FIXED: Video dimensions change handler with proper auto height handling
    $(document).on('input', '#videoHeight, #videoWidth', debounce(function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'video') return;

        const $video = $(selectedElement).find('iframe, video');
        const $container = $(selectedElement).find('.element-content');
        const height = $('#videoHeight').val();
        const width = $('#videoWidth').val();

        // Get container width to prevent overflow
        const containerWidth = $container.width();

        // ✅ FIX: Handle height - if empty or "auto", set to auto
        if (!height || height.toLowerCase() === 'auto') {
            $video.css({
                'height': 'auto',
                'max-height': 'none'
            });
            // Update placeholder
            $('#videoHeight').attr('placeholder', 'auto');
        } else {
            $video.css({
                'height': height + 'px',
                'max-height': 'none'
            });
        }

        // Handle width
        if (!width || width.toLowerCase() === 'auto') {
            $video.css({
                'width': '100%',
                'max-width': '100%'
            });
            $('#videoWidth').attr('placeholder', 'Auto');
        } else {
            // Constrain width to container width
            const finalWidth = Math.min(parseInt(width), containerWidth);

            $video.css({
                'width': finalWidth + 'px',
                'max-width': '100%'
            });

            // Update input to show actual applied width
            if (finalWidth < parseInt(width)) {
                $('#videoWidth').val(finalWidth);
            }
        }

        saveState();
    }, 500));

    // ✅ NEW: Video padding input handlers
    $(document).on('input', '#videoPaddingTop, #videoPaddingRight, #videoPaddingBottom, #videoPaddingLeft', debounce(function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'video') return;

        const $content = $(selectedElement).find('.element-content');

        const paddingTop = $('#videoPaddingTop').val() || '0';
        const paddingRight = $('#videoPaddingRight').val() || '0';
        const paddingBottom = $('#videoPaddingBottom').val() || '0';
        const paddingLeft = $('#videoPaddingLeft').val() || '0';

        $content.css({
            'padding-top': paddingTop + 'px',
            'padding-right': paddingRight + 'px',
            'padding-bottom': paddingBottom + 'px',
            'padding-left': paddingLeft + 'px'
        });

        saveState();
    }, 500));

    // ✅ NEW: Video margin input handlers
    $(document).on('input', '#videoMarginTop, #videoMarginRight, #videoMarginBottom, #videoMarginLeft', debounce(function () {
        if (!selectedElement || $(selectedElement).data('type') !== 'video') return;

        const $content = $(selectedElement).find('.element-content');

        const marginTop = $('#videoMarginTop').val() || '0';
        const marginRight = $('#videoMarginRight').val() || '0';
        const marginBottom = $('#videoMarginBottom').val() || '0';
        const marginLeft = $('#videoMarginLeft').val() || '0';

        $content.css({
            'margin-top': marginTop + 'px',
            'margin-right': marginRight + 'px',
            'margin-bottom': marginBottom + 'px',
            'margin-left': marginLeft + 'px'
        });

        saveState();
    }, 500));

    // ✅ NEW: Click handler for video element
    $(document).off('click.videoElement').on('click.videoElement', '.doc-element[data-type="video"]', function (e) {
        const $docElement = $(this);
        const $target = $(e.target);

        if ($target.closest('.element-toolbar-btn').length) {
            return;
        }

        e.preventDefault();
        e.stopPropagation();

        const wasSelected = $docElement.hasClass('selected');

        if (wasSelected) {
            $docElement.removeClass('selected');
            selectedElement = null;
            $('#rightPanel').addClass('hidden');
            $('#textFormattingToolbar').removeClass('show');
        } else {
            selectElement($docElement[0]);
        }

        return false;
    });

    // Add this function before the saveTemplate function (around line 7110)

    /**
     * Collect all pages and their elements with proper serialization
     */
    // Find the collectPages function (around line 7110) and UPDATE the text-field section:
    const collectPages = () => {
        const pages = [];

        $('.page-container').each(function (index) {
            const $page = $(this);
            const pageNumber = $page.data('page') || (index + 1);

            const pageData = {
                PageNumber: pageNumber,
                Elements: [],
                PageBreaks: []
            };

            // Collect page break separators
            $page.find('.page-break-separator').each(function () {
                const $separator = $(this);
                pageData.PageBreaks.push({
                    Top: $separator.css('top'),
                    PageBreak: $separator.data('page-break')
                });
            });

            // Collect all elements in this page
            $page.find('.doc-element').each(function () {
                const $element = $(this);
                const elementType = $element.data('type');

                // Get element content
                let content = '';
                const $content = $element.find('.element-content');

                if ($content.length) {
                    content = $content[0].outerHTML;
                }

                // Get element styles (for positioned elements)
                const styles = $element.attr('style') || '';

                // Collect element data
                const elementData = {
                    Id: $element.attr('id'),
                    Type: elementType,
                    Content: content,
                    Styles: styles,
                    Properties: {}
                };

                // For signature elements
                if (elementType === 'signature') {
                    elementData.Properties.signer = $element.data('signer') || $element.attr('data-signer') || '';
                    elementData.Properties.showName = $element.data('show-name') !== false;
                    elementData.Properties.signatureData = $element.data('signature-data') || '';
                }

                // ✅ CRITICAL FIX: For text-field elements - properly save custom values
                if (elementType === 'text-field') {
                    elementData.Properties.signer = $element.data('signer') || $element.attr('data-signer') || '';
                    elementData.Properties.required = $element.data('required') === true;
                    elementData.Properties.placeholder = $element.find('.textfield-placeholder').text() || '';

                    // ✅ NEW: Get custom values from BOTH data attribute AND jQuery data
                    let customValues = $element.data('custom-values');

                    // If not in jQuery data, try to get from HTML attribute
                    if (!customValues || !Array.isArray(customValues)) {
                        const customValuesAttr = $element.attr('data-custom-values');
                        if (customValuesAttr && customValuesAttr !== 'undefined' && customValuesAttr !== '[]') {
                            try {
                                customValues = JSON.parse(customValuesAttr);
                            } catch (e) {
                                console.error('❌ Failed to parse custom-values from attribute:', e);
                                customValues = [];
                            }
                        } else {
                            customValues = [];
                        }
                    }

                    // Save custom values if they exist
                    if (customValues && Array.isArray(customValues) && customValues.length > 0) {
                        elementData.Properties.customValues = customValues;
                        console.log('💾 Saving custom values for element:', $element.attr('id'), customValues);
                    }
                }

                // For date elements
                if (elementType === 'date') {
                    elementData.Properties.signer = $element.data('signer') || $element.attr('data-signer') || '';
                    elementData.Properties.required = $element.data('required') === true;
                    elementData.Properties.dateFormat = $element.data('date-format') || 'YYYY-MM-DD';
                    elementData.Properties.availableDates = $element.data('available-dates') || 'any';
                }

                // For initials elements
                if (elementType === 'initials') {
                    elementData.Properties.signer = $element.data('signer') || $element.attr('data-signer') || '';
                    elementData.Properties.required = $element.data('required') === true;
                }

                // For checkbox elements
                if (elementType === 'checkbox') {
                    elementData.Properties.signer = $element.data('signer') || $element.attr('data-signer') || '';
                    elementData.Properties.required = $element.data('required') === true;
                    elementData.Properties.preChecked = $element.data('pre-checked') === true;
                }

                pageData.Elements.push(elementData);
            });

            pages.push(pageData);
        });

        console.log('📄 Collected pages:', pages.length);
        return pages;
    };

    // Replace the existing saveTemplate function (around line 1450) with this updated version

    const saveTemplate = async () => {
        try {
            // 1. Save the template first
            const templateName = $('#templateName').val().trim() || "New Template";

            // ✅ CRITICAL FIX: Capture FULL element HTML with positioning
            let fullHtmlContent = '';

            $('.page-container').each(function () {
                $(this).find('.doc-element').each(function () {
                    const $element = $(this);

                    // ✅ Clone the element to preserve all attributes
                    const $clone = $element.clone();

                    // ✅ Remove designer-specific elements from clone
                    $clone.find('.element-toolbar, .element-drag-handle, .resize-handle, .page-menu-container').remove();

                    // ✅ Get the complete outer HTML with positioning
                    fullHtmlContent += $clone[0].outerHTML + '\n';
                });
            });

            const templateData = {
                id: templateId || null,
                name: templateName,
                description: $('#templateDescription').val() || '',
                htmlContent: fullHtmlContent,
                pages: []
            };

            $('.page-container').each(function () {
                const pageData = {
                    pageNumber: $(this).data('page'),
                    elements: []
                };

                $(this).find('.doc-element').each(function () {
                    const $element = $(this);
                    const elementData = {
                        id: $element.attr('id'),
                        type: $element.data('type'),
                        content: $element.find('.element-content')[0]?.outerHTML || '',
                        styles: $element.attr('style') || '',
                        properties: {
                            position: {
                                left: $element.css('left'),
                                top: $element.css('top')
                            },
                            dimensions: {
                                width: $element.css('width'),
                                height: $element.css('height')
                            }
                        }
                    };

                    if ($element.data('type') === 'signature') {
                        elementData.properties.signer = $element.data('signer');
                        elementData.properties.showName = $element.data('show-name');
                    } else if ($element.data('type') === 'text-field') {
                        elementData.properties.signer = $element.data('signer');
                        elementData.properties.required = $element.data('required');
                        elementData.properties.placeholder = $element.find('.textfield-placeholder').text();

                        const customValues = $element.data('custom-values');
                        if (customValues && Array.isArray(customValues) && customValues.length > 0) {
                            elementData.properties.customValues = customValues;
                        }
                    } else if ($element.data('type') === 'date') {
                        elementData.properties.signer = $element.data('signer');
                        elementData.properties.required = $element.data('required');
                        elementData.properties.dateFormat = $element.data('date-format');
                        elementData.properties.availableDates = $element.data('available-dates');
                    }

                    pageData.elements.push(elementData);
                });

                templateData.pages.push(pageData);
            });

            const token = localStorage.getItem('jwtToken');
            const response = await fetch('/api/template/save', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(templateData)
            });

            const result = await response.json();

            if (response.ok && result.StatusCode === 200) {
                templateId = result.TemplateId;

                // ✅ CRITICAL FIX 1: Enable Use Template button IMMEDIATELY
                $('#btnUseTemplate').prop('disabled', false).css({
                    'opacity': '1',
                    'cursor': 'pointer'
                }).removeAttr('title');

                console.log('✅ Use Template button enabled after save');

                // ✅ CRITICAL FIX 2: Update TemplateActions module state
                if (window.TemplateActions && typeof window.TemplateActions.updateButtonStates === 'function') {
                    window.TemplateActions.updateButtonStates();
                    console.log('✅ TemplateActions button states updated');
                }

                // ✅ 2. NOW SAVE RECIPIENTS AFTER TEMPLATE IS SAVED
                const recipientsResult = await window.RecipientsModule.save(templateId);

                if (recipientsResult) {
                    Swal.fire({
                        text: 'Template and recipients saved successfully!',
                        icon: 'success',
                        confirmButtonText: 'Ok',
                        customClass: {
                            confirmButton: 'btn btn-primary'
                        }
                    });
                } else {
                    // Template saved but recipients failed
                    Swal.fire({
                        text: 'Template saved successfully',
                        icon: 'warning',
                        confirmButtonText: 'Ok',
                        customClass: {
                            confirmButton: 'btn btn-primary'
                        }
                    });
                }

                // ✅ CRITICAL FIX 3: Update URL with template ID (if new template)
                if (templateId && !window.location.href.includes('id=')) {
                    const newUrl = `${window.location.pathname}?id=${templateId}`;
                    window.history.pushState({ path: newUrl }, '', newUrl);
                    console.log('✅ URL updated with template ID:', templateId);
                }

                // ✅ CRITICAL FIX 4: Trigger custom event for other modules
                $(document).trigger('templateSaved', [templateId]);

            } else {
                throw new Error(result.Message || 'Failed to save template');
            }
        } catch (error) {
            console.error('Save error:', error);

            Swal.fire({
                text: error.message || 'An error occurred while saving',
                icon: 'error',
                confirmButtonText: 'Ok',
                customClass: {
                    confirmButton: 'btn btn-primary'
                }
            });
        }
    };

    // Add template ID variable at the top of the file (around line 10)
    let templateId = null;

    // Add this function to load existing template when editing
    // Replace the entire loadTemplate function (around line 7200)
    const loadTemplate = async (id) => {
        try {
            const response = await fetch(`/api/template/load/${id}`);
            const result = await response.json();

            if (response.ok && result.StatusCode === 200) {
                const template = result.Template;

                // Set template name
                $('#templateName').val(template.Name || 'New Template');

                // Set template ID
                templateId = template.Id;

                // Initialize TemplateActions
                if (window.TemplateActions) {
                    window.TemplateActions.init(template.Id, template.IsTemplateEnabled || false);
                }

                // Clear existing pages except first
                $('.page-container').not(':first').remove();
                $('.page-container:first').empty();

                // Restore pages
                if (template.Pages && template.Pages.length > 0) {
                    template.Pages.forEach((pageData, index) => {
                        let $page;

                        if (index === 0) {
                            $page = $('.page-container:first');
                        } else {
                            const newPageId = `page-${pageData.PageNumber}`;
                            const newPage = `
                            <div class="page-container" id="${newPageId}" data-page="${pageData.PageNumber}" 
                                 style="min-height: 1123px; max-height: 1123px; overflow: visible; position: relative;">
                                <div class="page-menu-container" style="position: absolute; top: 10px; right: 10px; z-index: 100;">
                                    <button class="page-menu-btn" data-page-id="${newPageId}" title="Page options"
                                            style="background: white; border: 1px solid #d1d5db; color: #374151; 
                                                   cursor: pointer; padding: 6px 10px; border-radius: 6px;
                                                   display: flex; align-items: center; justify-content: center;
                                                   transition: all 0.2s; font-size: 18px; font-weight: bold;
                                                   box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);">⋮</button>
                                    <div class="page-dropdown-menu" data-page-id="${newPageId}"
                                         style="display: none; position: absolute; right: 0; top: 100%;
                                                background: white; border: 1px solid #e5e7eb; border-radius: 6px;
                                                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15); z-index: 1000;
                                                min-width: 150px; margin-top: 4px;">
                                        <button class="page-delete-option" data-page-id="${newPageId}"
                                                style="width: 100%; padding: 10px 16px; border: none; background: transparent;
                                                       text-align: left; cursor: pointer; color: #ef4444; font-size: 14px;
                                                       transition: background 0.2s; display: flex; align-items: center; gap: 10px;">
                                            <i class="fas fa-trash-alt" style="width: 16px;"></i>Delete Page
                                        </button>
                                    </div>
                                </div>
                            </div>
                        `;
                            $('#addPageBtn').before(newPage);
                            $page = $(`#${newPageId}`);

                            const pageEl = document.getElementById(newPageId);
                            pageEl.addEventListener('dragover', handleDragOver);
                            pageEl.addEventListener('drop', handleDrop);
                        }

                        // Restore elements
                        pageData.Elements.forEach(elementData => {
                            let toolbarHtml = '';

                            if (['text', 'image', 'table', 'video'].includes(elementData.Type)) {
                                toolbarHtml = `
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
                            `;
                            } else if (['signature', 'text-field', 'date', 'initials', 'checkbox'].includes(elementData.Type)) {
                                toolbarHtml = `
                                <div class="element-toolbar">
                                    <button class="element-toolbar-btn" data-action="duplicate"><i class="far fa-copy"></i></button>
                                    <button class="element-toolbar-btn" data-action="move"><i class="fas fa-arrows-alt"></i></button>
                                    <button class="element-toolbar-btn" data-action="delete"><i class="far fa-trash-alt"></i></button>
                                </div>
                                <div class="element-drag-handle"><i class="fas fa-grip-vertical"></i></div>
                            `;
                            }

                            const elementHtml = `
                            <div class="doc-element" id="${elementData.Id}" data-type="${elementData.Type}" style="${elementData.Styles}">
                                ${toolbarHtml}
                                ${elementData.Content}
                            </div>
                        `;

                            $page.append(elementHtml);

                            const $restoredElement = $page.find(`#${elementData.Id}`);

                            // ✅ CRITICAL FIX: Add resize handles for fillable fields
                            // Find this section in loadTemplate function (around line 7270)
                            // ✅ CRITICAL FIX: Add resize handles for fillable fields
                            if (['signature', 'text-field', 'date', 'initials', 'checkbox'].includes(elementData.Type)) {
                                // ✅ Ensure the element has proper positioning context
                                $restoredElement.css({
                                    'position': 'absolute',
                                    'display': 'flex',
                                    'flex-direction': 'column'
                                });

                                // ✅ Create resize handles with proper z-index
                                const handleColor = elementData.Type === 'signature' ? '#ef4444' :
                                    elementData.Type === 'date' ? '#ef4444' :
                                        elementData.Type === 'initials' ? '#8b5cf6' : '#3b82f6';

                                const resizeHandles = `
        <div class="resize-handle resize-handle-se" style="position: absolute; bottom: -4px; right: -4px; width: 8px; height: 8px; background: ${handleColor}; border: 1px solid white; border-radius: 50%; cursor: se-resize; z-index: 10; pointer-events: all;"></div>
        <div class="resize-handle resize-handle-sw" style="position: absolute; bottom: -4px; left: -4px; width: 8px; height: 8px; background: ${handleColor}; border: 1px solid white; border-radius: 50%; cursor: sw-resize; z-index: 10; pointer-events: all;"></div>
        <div class="resize-handle resize-handle-ne" style="position: absolute; top: -4px; right: -4px; width: 8px; height: 8px; background: ${handleColor}; border: 1px solid white; border-radius: 50%; cursor: ne-resize; z-index: 10; pointer-events: all;"></div>
        <div class="resize-handle resize-handle-nw" style="position: absolute; top: -4px; left: -4px; width: 8px; height: 8px; background: ${handleColor}; border: 1px solid white; border-radius: 50%; cursor: nw-resize; z-index: 10; pointer-events: all;"></div>
    `;

                                // ✅ Remove any existing handles first
                                $restoredElement.find('.resize-handle').remove();

                                // ✅ Append new handles
                                $restoredElement.append(resizeHandles);

                                console.log('✅ Resize handles added for:', elementData.Type, elementData.Id);
                            }

                            // Restore contenteditable
                            if (elementData.Type === 'text' || elementData.Type === 'table') {
                                $restoredElement.find('*').each(function () {
                                    const tagName = this.tagName.toLowerCase();
                                    if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'td'].includes(tagName)) {
                                        this.contentEditable = 'true';
                                        this.setAttribute('contenteditable', 'true');
                                        $(this).attr('contenteditable', 'true').attr('tabindex', '0');
                                    }
                                });
                            }

                            // Restore text-field properties
                            if (elementData.Type === 'text-field' && elementData.Properties) {
                                if (elementData.Properties.signer) {
                                    $restoredElement.data('signer', elementData.Properties.signer);
                                    $restoredElement.attr('data-signer', elementData.Properties.signer);
                                }

                                if (elementData.Properties.required !== undefined) {
                                    $restoredElement.data('required', elementData.Properties.required);
                                    $restoredElement.attr('data-required', elementData.Properties.required);
                                }

                                if (elementData.Properties.customValues && Array.isArray(elementData.Properties.customValues) && elementData.Properties.customValues.length > 0) {
                                    $restoredElement.data('custom-values', elementData.Properties.customValues);
                                    $restoredElement.attr('data-custom-values', JSON.stringify(elementData.Properties.customValues));

                                    const placeholderText = elementData.Properties.customValues.map(v => `{{${v}}}`).join(', ');
                                    $restoredElement.find('.textfield-placeholder')
                                        .text(placeholderText)
                                        .css({
                                            'font-style': 'italic',
                                            'font-size': '10px',
                                            'color': '#1e40af'
                                        });
                                } else if (elementData.Properties.placeholder) {
                                    $restoredElement.find('.textfield-placeholder')
                                        .text(elementData.Properties.placeholder)
                                        .css({
                                            'font-style': 'normal',
                                            'font-size': '11px'
                                        });
                                }
                            }
                        });
                    });
                }
            } else {
                throw new Error(result.Message || 'Failed to load template');
            }

            reinitializePageMenuHandlers();

        } catch (error) {
            console.error('Load error:', error);

            Swal.fire({
                text: error.message || 'An error occurred while loading the template',
                icon: 'error',
                confirmButtonText: 'Ok'
            });
        }
    };

    // ✅ ADD: Load users from database
    //const loadUsers = async (forceRefresh = false) => {
    //    try {
    //        // Use cache if available and not forcing refresh
    //        if (usersCache && !forceRefresh) {
    //            populateUserDropdown(usersCache);
    //            return usersCache;
    //        }

    //        console.log('📡 Fetching users from database...');

    //        const response = await fetch('/api/UserAPI/GetUsers');
    //        const result = await response.json();

    //        if (response.ok && result.StatusCode === 200) {
    //            usersCache = result.Users;
    //            console.log('✅ Users loaded:', usersCache.length);

    //            populateUserDropdown(usersCache);
    //            return usersCache;
    //        } else {
    //            throw new Error(result.Message || 'Failed to load users');
    //        }
    //    } catch (error) {
    //        console.error('❌ Error loading users:', error);

    //        if (typeof toastr !== 'undefined') {
    //            toastr.error('Failed to load users from database');
    //        }

    //        return [];
    //    }
    //};

    // ✅ ADD: Populate user dropdown
    //const populateUserDropdown = (users) => {
    //    const $dropdown = $('#textFieldSigner');

    //    // Clear existing options except the first one
    //    $dropdown.find('option:not(:first)').remove();

    //    if (!users || users.length === 0) {
    //        $dropdown.append('<option value="" disabled>No users available</option>');
    //        return;
    //    }

    //    // Add users to dropdown
    //    users.forEach(user => {
    //        const displayName = user.FullName || user.UserName || user.Email;

    //        $dropdown.append(`
    //        <option value="${user.UserId}"
    //                data-email="${user.Email || ''}"
    //                data-username="${user.UserName || ''}"
    //                data-fullname="${user.FullName || ''}"
    //                data-firstname="${user.FirstName || ''}"
    //                data-lastname="${user.LastName || ''}"
    //                data-phone="${user.Phone || ''}"
    //                data-department="${user.Department || ''}">
    //            ${displayName} ${user.Email ? '(' + user.Email + ')' : ''}
    //        </option>
    //    `);
    //    });

    //    console.log('✅ User dropdown populated with', users.length, 'users');
    //};

    // ✅ NEW: Auto-link text field to primary recipient when custom fields are added
    const autoLinkToPrimaryRecipient = ($element) => {
        if (!$element || $element.data('type') !== 'text-field') return;

        // Check if custom fields are present
        const customValues = $element.data('custom-values') || [];

        if (customValues.length > 0) {
            // Get primary recipient from RecipientsModule
            if (window.RecipientsModule && window.RecipientsModule.getPrimaryEmail) {
                const primaryEmail = window.RecipientsModule.getPrimaryEmail();

                if (primaryEmail) {
                    // Update the element's signer to primary recipient
                    $element.data('signer', primaryEmail);
                    $element.attr('data-signer', primaryEmail);

                    // Update the dropdown in properties panel if this element is selected
                    if (selectedElement && $(selectedElement).attr('id') === $element.attr('id')) {
                        $('#textFieldSigner').val(primaryEmail);
                        updateTextFieldStatusBadges(primaryEmail);
                    }

                    // Update the label with primary recipient name
                    const recipients = window.RecipientsModule.getRecipients();
                    const primaryRecipient = recipients.find(r => r.Email === primaryEmail);

                    if (primaryRecipient) {
                        $element.find('.textfield-label').text(primaryRecipient.Name || primaryEmail);
                    }

                    console.log('✅ Text field auto-linked to primary recipient:', primaryEmail);
                    return true;
                } else {
                    console.warn('⚠️ No primary recipient found');

                    // Show warning to user
                    if (typeof toastr !== 'undefined') {
                        toastr.warning('Please set a primary recipient first');
                    }
                    return false;
                }
            } else {
                console.error('❌ RecipientsModule not available');
                return false;
            }
        }

        return false;
    };

    // ✅ ADD: Load custom fields from database
    const loadCustomFields = async () => {
        try {
            // Use cache if available
            if (customFieldsCache) {
                renderCustomFields(customFieldsCache);
                return customFieldsCache;
            }

            $('#customFieldsLoading').show();
            $('#customFieldsList').hide();

            console.log('📡 Fetching custom fields from database...');

            const response = await fetch('/api/template/GetUserFields');
            const result = await response.json();

            $('#customFieldsLoading').hide();

            if (response.ok && result.StatusCode === 200) {
                customFieldsCache = result.Fields;
                console.log('✅ Custom fields loaded:', customFieldsCache.length);

                renderCustomFields(customFieldsCache);
                return customFieldsCache;
            } else {
                throw new Error(result.Message || 'Failed to load custom fields');
            }
        } catch (error) {
            console.error('❌ Error loading custom fields:', error);
            $('#customFieldsLoading').hide();

            $('#customFieldsList').html(`
            <div style="text-align: center; padding: 40px; color: #ef4444;">
                <i class="fas fa-exclamation-triangle" style="font-size: 32px; margin-bottom: 10px;"></i>
                <p>Failed to load custom fields</p>
                <button onclick="loadCustomFields()" class="btn-primary" style="margin-top: 10px;">Retry</button>
            </div>
        `);

            return [];
        }
    };

    // ✅ ADD: Render custom fields in modal
    const renderCustomFields = (fields) => {
        const $container = $('#customFieldsList');
        $container.empty().show();

        if (!fields || fields.length === 0) {
            $container.html(`
            <div style="text-align: center; padding: 40px; color: #9ca3af;">
                <p>No custom fields available</p>
            </div>
        `);
            return;
        }

        // Group fields by category
        const grouped = {};
        fields.forEach(field => {
            const category = field.Category || 'Other';
            if (!grouped[category]) {
                grouped[category] = [];
            }
            grouped[category].push(field);
        });

        // Render grouped fields
        Object.keys(grouped).forEach(category => {
            const categoryHtml = `
            <div class="field-category" style="margin-bottom: 20px;">
                <h4 style="font-size: 13px; font-weight: 600; color: #6b7280; text-transform: uppercase; 
                           letter-spacing: 0.5px; margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid #e5e7eb;">
                    <i class="fas fa-user" style="margin-right: 6px;"></i>
                    ${category}
                </h4>
                <div class="field-items" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;">
                    ${grouped[category].map(field => `
                        <button class="custom-field-option" 
                                data-field="${field.Value}" 
                                data-label="${field.Label}"
                                style="padding: 10px 12px; background: white; border: 1px solid #e5e7eb; 
                                       border-radius: 6px; font-size: 13px; color: #374151; cursor: pointer; 
                                       transition: all 0.2s; text-align: left; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-link" style="font-size: 12px; color: #6b7280;"></i>
                            ${field.Label}
                        </button>
                    `).join('')}
                </div>
            </div>
        `;

            $container.append(categoryHtml);
        });

        console.log('✅ Custom fields rendered');
    };

    // ✅ ADD: Event handlers in initEventListeners function
    const initTextFieldEventHandlers = () => {
        // Refresh users button
        $(document).off('click.refreshUsers').on('click.refreshUsers', '#refreshUsersBtn', async function (e) {
            e.preventDefault();
            const $icon = $(this).find('i');

            $icon.addClass('fa-spin');
            await loadUsers(true); // Force refresh
            $icon.removeClass('fa-spin');

            if (typeof toastr !== 'undefined') {
                toastr.success('Users refreshed successfully');
            }
        });

        // Text field signer dropdown change
        // ✅ UPDATED: Text field signer dropdown change
        $(document).off('change.textFieldSigner').on('change.textFieldSigner', '#textFieldSigner', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

            const signerEmail = $(this).val();
            $(selectedElement).data('signer', signerEmail);

            // Get the recipient name from the selected option
            const selectedOption = $(this).find('option:selected');
            const recipientName = selectedOption.data('name') || selectedOption.text();

            // Update label with actual recipient name
            $(selectedElement).find('.textfield-label').text(recipientName);

            setTimeout(() => saveState(), 100);
        });

        // Text field placeholder change
        $(document).off('input.textFieldPlaceholder').on('input.textFieldPlaceholder', '#textFieldPlaceholder', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

            const placeholder = $(this).val();

            // Only update if no custom fields are linked
            const customValues = $(selectedElement).data('custom-values') || [];
            if (customValues.length === 0) {
                $(selectedElement).find('.textfield-placeholder').text(placeholder || 'Enter value');
            }

            setTimeout(() => saveState(), 100);
        });

        // Text field required checkbox
        $(document).off('change.textFieldRequired').on('change.textFieldRequired', '#textFieldRequired', function () {
            if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

            const required = $(this).is(':checked');
            $(selectedElement).data('required', required);

            if (required) {
                $(selectedElement).find('.required-badge').show();
            } else {
                $(selectedElement).find('.required-badge').hide();
            }

            setTimeout(() => saveState(), 100);
        });

        // Add Linked Field button click
        $(document).off('click.btnAddLinkedField').on('click.btnAddLinkedField', '#btnAddLinkedField', async function (e) {
            e.preventDefault();
            if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

            // Load custom fields and open modal
            await loadCustomFields();
            $('#customFieldModal').fadeIn(200);
        });

        // Close custom field modal
        $(document).off('click.closeCustomFieldModal').on('click.closeCustomFieldModal', '#closeCustomFieldModal', function () {
            $('#customFieldModal').fadeOut(200);
        });

        // Custom field option click
        $(document).off('click.customFieldOption').on('click.customFieldOption', '.custom-field-option', function (e) {
            e.preventDefault();

            if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

            const fieldValue = $(this).data('field');
            const fieldLabel = $(this).data('label');

            addLinkedField(fieldValue, fieldLabel);

            $('#customFieldModal').fadeOut(200);

            setTimeout(() => saveState(), 100);
        });

        // Remove linked field
        $(document).off('click.removeLinkedField').on('click.removeLinkedField', '.remove-linked-field', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const $badge = $(this).closest('.linked-field-badge');
            const fieldValue = $badge.data('field-value');

            if (selectedElement) {
                const $element = $(selectedElement);
                let customValues = $element.data('custom-values') || [];
                customValues = customValues.filter(v => v !== fieldValue);
                $element.data('custom-values', customValues);
                $element.attr('data-custom-values', JSON.stringify(customValues));

                // Update placeholder
                updateTextFieldPlaceholder($element);
            }

            $badge.remove();

            if ($('#linkedFieldsList .linked-field-badge').length === 0) {
                $('#linkedFieldsList').hide();
                $('#emptyLinkedFieldsState').show();
            }

            setTimeout(() => saveState(), 100);
        });

        // Search custom fields
        $(document).off('input.customFieldSearch').on('input.customFieldSearch', '#customFieldSearch', function () {
            const searchTerm = $(this).val().toLowerCase();

            $('.custom-field-option').each(function () {
                const label = $(this).data('label').toLowerCase();
                const field = $(this).data('field').toLowerCase();

                if (label.includes(searchTerm) || field.includes(searchTerm)) {
                    $(this).show();
                } else {
                    $(this).hide();
                }
            });
        });

        // Click handler for text-field element
        $(document).off('click.textFieldElement').on('click.textFieldElement', '.doc-element[data-type="text-field"]', function (e) {
            const $docElement = $(this);
            const $target = $(e.target);

            if ($target.closest('.element-toolbar-btn').length || $target.hasClass('resize-handle')) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();

            const wasSelected = $docElement.hasClass('selected');

            if (wasSelected) {
                $docElement.removeClass('selected');
                selectedElement = null;
                $('#rightPanel').addClass('hidden');
                $('#textFormattingToolbar').removeClass('show');
            } else {
                selectElement($docElement[0]);
            }

            return false;
        });
    };

    // ✅ ADD: Add linked field badge
    // ✅ UPDATED: Add linked field badge with auto-linking to primary
    const addLinkedField = (fieldValue, fieldLabel) => {
        if (!selectedElement || $(selectedElement).data('type') !== 'text-field') return;

        const $element = $(selectedElement);

        let customValues = $element.data('custom-values') || [];

        if (customValues.includes(fieldValue)) {
            if (typeof toastr !== 'undefined') {
                toastr.warning('This field is already linked');
            }
            return;
        }

        customValues.push(fieldValue);
        $element.data('custom-values', customValues);
        $element.attr('data-custom-values', JSON.stringify(customValues));

        const badgeHtml = `
        <div class="linked-field-badge" data-field-value="${fieldValue}"
             style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; 
                    background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; 
                    font-size: 12px; color: #1e40af; font-weight: 500;">
            <span style="display: flex; align-items: center; gap: 4px;">
                <i class="fas fa-link" style="font-size: 10px;"></i>
                ${fieldLabel}
            </span>
            <button class="remove-linked-field" title="Remove" type="button"
                    style="background: transparent; border: none; color: #1e40af; 
                           font-size: 18px; line-height: 1; cursor: pointer; padding: 0; 
                           width: 20px; height: 20px; display: flex; align-items: center; 
                           justify-content: center; border-radius: 50%; transition: all 0.2s;">×</button>
        </div>
    `;

        $('#emptyLinkedFieldsState').hide();
        $('#linkedFieldsList').css('display', 'flex').append(badgeHtml);

        updateTextFieldPlaceholder($element);

        // ✅ NEW: Auto-link to primary recipient when custom field is added
        autoLinkToPrimaryRecipient($element);

        // ✅ Show notification to user
        if (typeof toastr !== 'undefined') {
            toastr.info('This field is now linked to the Primary recipient');
        }
    };

    // ✅ ADD: Update text field placeholder
    const updateTextFieldPlaceholder = ($element) => {
        const customValues = $element.data('custom-values') || [];

        if (customValues.length > 0) {
            const placeholderText = customValues.map(v => `{{${v}}}`).join(', ');
            $element.find('.textfield-placeholder')
                .text(placeholderText)
                .css('font-style', 'italic')
                .css('font-size', '10px');
        } else {
            const placeholder = $('#textFieldPlaceholder').val() || 'Enter value';
            $element.find('.textfield-placeholder')
                .text(placeholder)
                .css('font-style', 'normal')
                .css('font-size', '11px');
        }
    };

    // Initialize: Check if editing existing template
    $(document).ready(() => {
        const urlParams = new URLSearchParams(window.location.search);
        const id = urlParams.get('id');

        if (id) {
            templateId = parseInt(id);
            loadTemplate(templateId);
        }

        // Initialize text field event handlers
        initTextFieldEventHandlers();

        //// Load users on page load
        //loadUsers();
    });

    // Update publish button handler
    const publishTemplate = async () => {
        if (!templateId) {
            Swal.fire({
                text: 'Please save the template first before publishing',
                icon: 'warning',
                confirmButtonText: 'Ok'
            });
            return;
        }

        try {
            //showSpinner();

            const response = await fetch(`/api/template/publish/${templateId}`, {
                method: 'POST'
            });

            const result = await response.json();

            //hideSpinner();

            if (response.ok && result.StatusCode === 200) {
                Swal.fire({
                    text: 'Template published successfully!',
                    icon: 'success',
                    confirmButtonText: 'Ok'
                });
            } else {
                throw new Error(result.Message || 'Failed to publish template');
            }
        } catch (error) {
            //hideSpinner();
            console.error('Publish error:', error);

            Swal.fire({
                text: error.message || 'An error occurred while publishing the template',
                icon: 'error',
                confirmButtonText: 'Ok'
            });
        }
    };
    // ✅ Return public API - ADD THIS AT THE END OF THE FILE
    return {
        init
    };
})();

// ✅ Initialize on document ready - ADD THIS AT THE VERY END
$(document).ready(() => {
    TemplateDesigner.init();
});

//// At the end of $(document).ready() in designer.js (around line 5100):
//$(document).ready(() => {
//    const urlParams = new URLSearchParams(window.location.search);
//    const id = urlParams.get('id');

//    if (id) {
//        loadTemplate(parseInt(id));
//    } else {
//        // ✅ NEW: Initialize for new templates too
//        if (window.TemplateActions) {
//            window.TemplateActions.init(null, false);
//            //console.log('✅ TemplateActions initialized for new template');
//        }
//    }
//});