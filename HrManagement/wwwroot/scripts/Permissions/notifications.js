HRMSUtil.onDOMContentLoaded(function () {

    $(async function () {
        showSpinner();
        await loadEmployees();
        await loadModules();
        await renderModuleRows();
        hideSpinner();
    });

});

function loadEmployees() {
    return new Promise(resolve => {
        Ajax.post(sitePath + 'api/ModuleNotificationAPI/Employees', null, function (response) {
            if (response.StatusCode === 200) {
                employees = response.Data;
            } else {
                showError();
            }
            resolve();
        });
    });
}

function loadModules() {
    return new Promise(resolve => {
        Ajax.post(sitePath + 'api/ModuleNotificationAPI/Modules', {}, function (response) {
            if (response.StatusCode === 200) {
                modules = response.Data;
            } else {
                showError();
            }
            resolve();
        });
    });
}
function updateCount($select) {
    const count = $select.find(':selected').length;
    const $rendered = $select.next('.select2').find('.select2-selection__rendered');
    $rendered.text(count > 0 ? count + " Employee selected" : "");
}
async function renderModuleRows() {
    const $tb = $('#moduleTbody').empty();

    for (const m of modules) {
        const empOptions = employees.map(e => `<option value="${e.Id}">${e.EmployeeName}</option>`).join('');
        const row = $(`
            <tr data-module-id="${m.Id}">
                <td>${m.ModuleTitle}</td>
                <td>
                  <select class="form-select employee-select" multiple="multiple">
                     ${empOptions}
                  </select>
                </td>
                <td class="text-center"><input type="checkbox" class="form-check-input email-check"></td>
                <td class="text-center">
                    <button class="btn btn-sm btn-primary update-btn">Update</button>
                </td>
            </tr>
        `);

        $tb.append(row);

        const $select = row.find('.employee-select').select2({
            placeholder: "Select an Employee",
            closeOnSelect: false,
            allowClear: true,
            width: '100%'
        });

        // Initial count
        updateCount($select);

        // Update count on change
        $select.on('change', function () {
            updateCount($(this));
        });


        // Load permissions for this module (now filtered by moduleId)
        await new Promise(resolve => {
            console.log(m.Id);
            Ajax.get(sitePath + "api/ModuleNotificationAPI/GetPermissions?moduleId=" + m.Id, function (response) {
            //Ajax.post(sitePath + 'api/ModuleNotificationAPI/GetPermissions', { moduleId: m.Id }, function (response) {
                if (response.StatusCode === 200) {
                    const perms = response.Data;
                    if (perms.length > 0) {
                        const empIds = perms.map(p => p.EmployeeId.toString());
                        row.find('.employee-select').val(empIds).trigger('change');

                        // Only this row’s checkbox
                        row.find('.email-check').prop('checked', perms.every(p => p.IsEmail));
                    }
                }
                resolve();
            });
        });
    }
}

// Collect payload for one row
function collectRowPayload($row) {
    const moduleId = parseInt($row.data('module-id'));
    const selectedEmployees = $row.find('.employee-select').val() || [];
    const isEmail = $row.find('.email-check').is(':checked');

    return selectedEmployees.map(empId => ({
        employeeId: parseInt(empId),
        moduleId,
        isEmail
    }));
}

// Update button handler (per row)
$('#moduleTbody').on('click', '.update-btn', function () {
    const $row = $(this).closest('tr');
    const payload = collectRowPayload($row);
    Swal.fire({
        text: "Are you sure you want to change the Notification permission status?",
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Yes",
        cancelButtonText: "No",
        buttonsStyling: false,
        customClass: {
            confirmButton: "btn btn-primary",
            cancelButton: "btn btn-secondary"
        },
        allowEscapeKey: false,
        allowOutsideClick: false,
        didOpen: function () {
            hideSpinner();
        }
    }).then((result) => {
        if (result.isConfirmed) {
            Ajax.post(sitePath + 'api/ModuleNotificationAPI/Permissions', payload, function (response) {
                if (response.StatusCode === 200) {
                    Swal.fire({
                        text: "Notification settings saved successfully.",
                        icon: "success",
                        buttonsStyling: false,
                        confirmButtonText: "Ok",
                        customClass: { confirmButton: "btn btn-primary" }
                    }).then(() => renderModuleRows()); // refresh without full reload
                } else {
                    showError();
                }
            });


        } else if (result.dismiss === Swal.DismissReason.cancel) {
        }
    });
});

function showError() {
    Swal.fire({
        text: "Error occurred. Please contact your system administrator.",
        icon: "error",
        buttonsStyling: false,
        confirmButtonText: "Ok",
        customClass: { confirmButton: "btn btn-primary" }
    });
}