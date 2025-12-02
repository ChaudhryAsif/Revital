"use strict";

(function () {
    let deleteTemplateId = null;

    // Initialize on page load
    $(document).ready(function () {
        // ✅ Hide spinner when page loads
        hideSpinner();

        initializeFilters();
        initializeSearch();
    });

    // ✅ Function to hide spinner
    function hideSpinner() {
        if (typeof window.hideSpinner === 'function') {
            window.hideSpinner();
        }
        // Alternative: Direct manipulation
        $('#spinner').fadeOut();
        $('.spinner-overlay').fadeOut();
    }

    // ✅ Function to show spinner
    function showSpinner() {
        if (typeof window.showSpinner === 'function') {
            window.showSpinner();
        }
        // Alternative: Direct manipulation
        $('#spinner').fadeIn();
        $('.spinner-overlay').fadeIn();
    }

    // Initialize filter functionality
    function initializeFilters() {
        $('#statusFilter, #sortBy, #recordsPerPage').on('change', function () {
            filterAndSortTemplates();
        });

        // Search button click
        $('#btnSearch').on('click', function () {
            filterAndSortTemplates();
        });
    }

    // Initialize search functionality
    function initializeSearch() {
        let searchTimeout;
        $('#searchInput').on('input', function () {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(filterAndSortTemplates, 300);
        });

        // Enter key to search
        $('#searchInput').on('keypress', function (e) {
            if (e.which === 13) {
                e.preventDefault();
                filterAndSortTemplates();
            }
        });
    }

    // Filter and sort templates
    function filterAndSortTemplates() {
        const searchTerm = $('#searchInput').val().toLowerCase();
        const statusFilter = $('#statusFilter').val();
        const sortBy = $('#sortBy').val();

        let $rows = $('.template-row');

        // Filter
        $rows.each(function () {
            const $row = $(this);
            const name = $row.data('name');
            const status = $row.data('status');

            let showRow = true;

            // Search filter
            if (searchTerm && !name.includes(searchTerm)) {
                showRow = false;
            }

            // Status filter
            if (statusFilter && status !== statusFilter) {
                showRow = false;
            }

            $row.toggle(showRow);
        });

        // Sort
        const $tbody = $('#templatesTableBody');
        $rows = $rows.filter(':visible').sort(function (a, b) {
            const $a = $(a);
            const $b = $(b);

            switch (sortBy) {
                case 'newest':
                    return $b.data('date') - $a.data('date');
                case 'oldest':
                    return $a.data('date') - $b.data('date');
                case 'name':
                    return $a.data('name').localeCompare($b.data('name'));
                default:
                    return 0;
            }
        });

        $tbody.append($rows);
    }

    // Delete template
    window.deleteTemplate = function (id, name) {
        deleteTemplateId = id;
        $('#deleteTemplateName').text(name);
        new bootstrap.Modal(document.getElementById('deleteModal')).show();
    };

    // Confirm delete
    $('#confirmDeleteBtn').on('click', async function () {
        if (!deleteTemplateId) return;

        try {
            showSpinner();

            const token = localStorage.getItem('jwtToken');
            const response = await fetch(`/api/template/delete/${deleteTemplateId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            const result = await response.json();

            if (response.ok && result.StatusCode === 200) {
                // Remove row from table
                $(`.template-row`).filter(function () {
                    return $(this).find('[onclick*="deleteTemplate(' + deleteTemplateId + ',"]').length > 0;
                }).fadeOut(300, function () {
                    $(this).remove();

                    // Show empty state if no templates
                    if ($('.template-row:visible').length === 0) {
                        location.reload();
                    }
                });

                // Hide modal
                bootstrap.Modal.getInstance(document.getElementById('deleteModal')).hide();

                // Show success message
                if (typeof toastr !== 'undefined') {
                    toastr.success('Template deleted successfully');
                }
            } else {
                throw new Error(result.Message || 'Failed to delete template');
            }
        } catch (error) {
            console.error('Delete error:', error);
            if (typeof toastr !== 'undefined') {
                toastr.error(error.message || 'Failed to delete template');
            } else {
                alert(error.message || 'Failed to delete template');
            }
        } finally {
            hideSpinner();
        }

        deleteTemplateId = null;
    });

    // Duplicate template
    window.duplicateTemplate = async function (id) {
        try {
            showSpinner();

            const token = localStorage.getItem('jwtToken');
            const response = await fetch(`/api/template/duplicate/${id}`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            const result = await response.json();

            if (response.ok && result.StatusCode === 200) {
                if (typeof toastr !== 'undefined') {
                    toastr.success('Template duplicated successfully');
                }

                // Reload page to show new template
                setTimeout(() => location.reload(), 1000);
            } else {
                throw new Error(result.Message || 'Failed to duplicate template');
            }
        } catch (error) {
            console.error('Duplicate error:', error);
            if (typeof toastr !== 'undefined') {
                toastr.error(error.message || 'Failed to duplicate template');
            } else {
                alert(error.message || 'Failed to duplicate template');
            }
        } finally {
            hideSpinner();
        }
    };

    // Preview template
    window.previewTemplate = function (id) {
        window.open(`/Template/Preview?id=${id}`, '_blank');
    };

})();