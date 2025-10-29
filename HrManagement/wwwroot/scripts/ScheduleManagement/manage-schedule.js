HRMSUtil.onDOMContentLoaded(function () {
    const datepickerOptions = {
        dateFormat: "dd/mm/yy",
        changeMonth: true,
        changeYear: true,
        yearRange: "2000:2050",
        showAnim: "fadeIn"
    };
    const today = new Date();
    const twoMonthsBefore = new Date(today);
    twoMonthsBefore.setMonth(today.getMonth() - 1);
    const twoMonthsAfter = new Date(today);
    twoMonthsAfter.setMonth(today.getMonth() + 1);
    $j("#startdate").datepicker({
        ...datepickerOptions,
        defaultDate: twoMonthsBefore,
        setDate: twoMonthsBefore
    });
    $j("#startdate").datepicker("setDate", twoMonthsBefore);
    $j("#enddate").datepicker({
        ...datepickerOptions,
        defaultDate: twoMonthsAfter,
        setDate: twoMonthsAfter
    });
    $j("#enddate").datepicker("setDate", twoMonthsAfter);
    unspin();
});

var RenderData = function () {
    $("#tbl_manageschedule").DataTable({
        searching: false,
        ordering: true,
        paging: true,
        responsive: true,
        processing: true,
        pagingType: 'simple_numbers',
        language: {
            info: "Showing _START_ to _END_ of _TOTAL_ entries",
            infoEmpty: "Showing 0 to 0 of 0 entries",
            lengthMenu: "_MENU_ records",
            zeroRecords: 'No records to display',
        },
        lengthMenu: [[10, 25, 50, 100], [10, 25, 50, 100]],
        responsive: {
            details: {
                type: 'column',
                defaultContent: '',
                target: 0
            },
        },
        columns: [
            { class: "control", orderable: false, data: null, defaultContent: "" },
            { title: 'Employee Name', data: "EmployeeName", className: 'all nowrap' },
            { title: 'Site', data: "SiteName", className: 'all nowrap' },
            { title: 'Start Date', data: "StartDate", className: 'all nowrap' },
            { title: 'End Date', data: "EndDate", className: 'all nowrap' },
            { title: 'Schedule', data: "EmployeeHoursJson", className: 'all nowrap' },
            { title: 'Is Delete Requested', data: "IsActive", className: 'all nowrap' },
            { title: 'Action', data: null, className: 'all nowrap' }
        ],
        columnDefs: [
            { className: "dtr-control", orderable: false, targets: 0 },

            // Start Date
            {
                targets: 3,
                render: function (data, type, row) {
                    return FormatDate(row["StartDate"]);
                }
            },
            // End Date
            {
                targets: 4,
                render: function (data, type, row) {
                    return FormatDate(row["EndDate"]);
                }
            },
            {
                targets: 5,
                render: function (data, type, row) {
                    if (!row.EmployeeHoursJson) return '';

                    let hours;
                    try {
                        hours = JSON.parse(row.EmployeeHoursJson);
                    } catch (e) {
                        return '';
                    }

                    const daysOrder = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
                    let tooltipHtml = '';

                    daysOrder.forEach(day => {
                        const dayData = hours[day];
                        let lines = [];

                        // Regular weekly ranges
                        if (dayData && dayData.open) {
                            const ranges = (dayData.ranges || [])
                                .filter(r => r.assigned && r.start && r.end)
                                .map(r => `${formatTimeToAmPm(r.start)}–${formatTimeToAmPm(r.end)}`);
                            if (ranges.length) {
                                lines.push(ranges.join('<br>'));
                            }
                        }

                        // Extra entries that fall on this weekday
                        if (Array.isArray(hours.Extra)) {
                            hours.Extra.forEach(extra => {
                                if (extra.assigned && Array.isArray(extra.date)) {
                                    extra.date.forEach(d => {
                                        // Parse date string "DD/MM/YYYY" to get weekday
                                        const parts = d.split('/');
                                        if (parts.length === 3) {
                                            const dt = new Date(parts[2], parts[1] - 1, parts[0]);
                                            const weekday = dt.toLocaleDateString('en-US', { weekday: 'long' });
                                            if (weekday === day) {
                                                lines.push(`${formatTimeToAmPm(extra.start)}–${formatTimeToAmPm(extra.end)}`);
                                            }
                                        }
                                    });
                                }
                            });
                        }

                        if (lines.length === 0) {
                            tooltipHtml += `<strong>${day}</strong><br>Closed<br><br>`;
                        } else {
                            tooltipHtml += `<strong>${day}</strong><br>${lines.join('<br>')}<br><br>`;
                        }
                    });

                    return `
            <span class="badge p-4 bg-primary text-white"
                data-bs-toggle="tooltip"
                data-bs-html="true"
                data-bs-title="${tooltipHtml}">
                View Schedule
            </span>
        `;
                }
            },






            // Is Delete Requested
            {
                targets: 6,
                render: function (data, type, row) {
                    return row['IsActive'] ? "No" : "Yes";
                }
            },
            // Action buttons
            {
                targets: -1,
                orderable: false,
                render: function (data, type, row) {
                    var btns = '';
                    btns += '<span type="button" data-id="' + row["Id"] + '" class="btn btn-sm btn-primary btn-icon me-1 mt-1 btnedit" title="Edit Schedule"><i class="fa fa-pencil-square"></i></span>';

                    if (row["IsActive"] && UserRoleName.toLowerCase().includes('admin')) {
                        btns += '<span type="button" class="btn btn-sm btn-danger btn-icon me-1 mt-1 btndelete" data-id="' + row["Id"] + '" title="Delete Schedule"><i class="fa fa-trash"></i></span>';
                    }

                    if (UserRoleName.toLowerCase().includes('super admin') &&
                        (!row["IsActive"] || row["IsActive"] === 'false') &&
                        (!row["IsActiveApproved"] || row["IsActiveApproved"] === 'false' || row["IsActiveApproved"] === null || row["IsActiveApproved"] === '')) {
                        btns += '<span type="button" class="btn btn-sm btn-warning btn-icon me-1 mt-1 btnApprovedelete" data-id="' + row["Id"] + '" title="Approve Schedule Deletion"><i class="fa fa-trash"></i></span>';
                    }

                    return btns;
                }
            }
        ],
        iDisplayLength: 10,
        bSortClasses: false,
        bPaginate: true,
        bAutoWidth: false,
        autoWidth: false,
        filter: false,
        bDestroy: true,
        bDeferRender: true,
        bServerSide: true,
        sAjaxSource: sitePath + "api/ScheduleManagementAPI/GetManageScheduleData",
        fnServerParams: function (aoData) { },
        fnPreDrawCallback: function () {
            return true;
        },
        fnServerData: function (sSource, aoData, fnCallback) {
            blockTable();
            var queryData = getScheduleFilters();
            aoData.forEach(function (item) {
                queryData[item.name] = item.value;
            });
            queryData.SortCol = queryData["mDataProp_" + queryData.iSortCol_0];
            Ajax.post(sSource, queryData, function (data) {
                if (data) {
                    console.log(data);
                    fnCallback(data);
                } else {
                    fnCallback();
                }
            });
        },
        fnDrawCallback: function () {
            unblockTable();
            hideOverlay();
            // Re-initialize Bootstrap tooltips
            const tooltipTriggerList = document.querySelectorAll('[data-bs-toggle="tooltip"]');
            tooltipTriggerList.forEach(el => new bootstrap.Tooltip(el));
        },
        dom:
            "<'row mb-2'" +
            "<'col-sm-6 d-flex align-items-center justify-conten-start dt-toolbar'l>" +
            "<'col-sm-6 d-flex align-items-center justify-content-end dt-toolbar'f>" +
            ">" +
            "<'table-responsive'tr>" +
            "<'row'" +
            "<'col-sm-12 col-md-5 d-flex align-items-center justify-content-center justify-content-md-start'i>" +
            "<'col-sm-12 col-md-7 d-flex align-items-center justify-content-center justify-content-md-end'p>" +
            ">"
    });
}
function formatTimeToAmPm(timeStr) {
    const [hour, minute] = timeStr.split(':').map(Number);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minute.toString().padStart(2, '0')} ${ampm}`;
}

function convertToISO(dateStr) {
    const [day, month, year] = dateStr.split('/');
    return `${year}-${month}-${day}`;
}

function getScheduleFilters() {
    var filter = {};

    // Employee filter
    filter.EmployeeCode = ($("#employeefilter").val() != '' && $("#employeefilter").val() != null && $("#employeefilter").val() != 0)
        ? [parseInt($("#employeefilter").val())]
        : null;

    // Site filter
    filter.SiteId = ($("#sitefilter").val() != '' && $("#sitefilter").val() != null && $("#sitefilter").val() != 0)
        ? [parseInt($("#sitefilter").val())]
        : null;

    // Dates
    filter.StartDate = convertToISO($("#startdate").val());
    filter.EndDate = convertToISO($("#enddate").val());

    // If no employee selected, include all employees
    if (filter.EmployeeCode == null || filter.EmployeeCode.length === 0) {
        var empSelect = document.getElementById("employeefilter");
        filter.EmployeeCode = [];
        for (var i = 0; i < empSelect.options.length; i++) {
            if (empSelect.options[i].value != null && empSelect.options[i].value !== '') {
                filter.EmployeeCode.push(parseInt(empSelect.options[i].value));
            }
        }
    }

    // If no site selected, include all sites
    if (filter.SiteId == null || filter.SiteId.length === 0) {
        var siteSelect = document.getElementById("sitefilter");
        filter.SiteId = [];
        for (var j = 0; j < siteSelect.options.length; j++) {
            if (siteSelect.options[j].value != null && siteSelect.options[j].value !== '') {
                filter.SiteId.push(parseInt(siteSelect.options[j].value));
            }
        }
    }

    return filter;
}


$(document).on("click", ".btndelete", function () {

    var $self = $(this);
    var Id = $self.data("id");

    Swal.fire({
        text: "Are you sure you want to delete this Schedule?",
        icon: "question",
        buttonsStyling: false,
        confirmButtonText: "Yes",
        cancelButtonText: "No",
        showCancelButton: true,
        allowEscapeKey: false,
        allowOutsideClick: false,
        customClass: {
            confirmButton: "btn btn-primary",
            cancelButton: "btn btn-secondary"
        }
    }).then(function (result) {
        if (result.isConfirmed) {

            Ajax.post(sitePath + "api/ScheduleManagementAPI/DeleteScheduleById?Id=" + Id, null, function (resp) {
                if (resp.StatusCode == 200) {

                    Swal.fire({
                        text: "Schedule deletion requested successfully.",
                        icon: "success",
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
                    }).then(function (result) {
                        if (result.isConfirmed) {
                            window.location.href = "/ScheduleManagement/Index";
                        }
                    });
                }
                else {
                    Swal.fire({
                        text: "Error occured. Please contact your system administrator.",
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

            });
        }
    });

});

$(document).on("click", ".btnApprovedelete", function () {

    var $self = $(this);
    var Id = $self.data("id");

    Swal.fire({
        text: "Are you sure you want to approve deletion of this Schedule?",
        icon: "question",
        buttonsStyling: false,
        confirmButtonText: "Yes",
        cancelButtonText: "No",
        showCancelButton: true,
        allowEscapeKey: false,
        allowOutsideClick: false,
        customClass: {
            confirmButton: "btn btn-primary",
            cancelButton: "btn btn-secondary"
        }
    }).then(function (result) {
        if (result.isConfirmed) {

            Ajax.post(sitePath + "api/ScheduleManagementAPI/ApproveDeleteScheduleById?Id=" + Id, null, function (resp) {
                if (resp.StatusCode == 200) {

                    Swal.fire({
                        text: "Schedule deletion approved successfully.",
                        icon: "success",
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
                    }).then(function (result) {
                        if (result.isConfirmed) {
                            window.location.href = "/ScheduleManagement/Index";
                        }
                    });
                }
                else {
                    Swal.fire({
                        text: "Error occured. Please contact your system administrator.",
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

            });
        }
    });

});


$('#btnSearch').click(function () {
    filterEmployees();
});
$('#btnClear').click(function () {
    cancelSearch();
});


function filterEmployees() {
    showSpinner();
    //savePageState();
    //saveSearchState();
    RenderData();
    hideSpinner();
}

function cancelSearch() {
    var nURL = window.location.href.replace(/([&\?]SaveState=true*$|key=val&|[?&]key=val(?=#))/, '');
    //clearSearchState();
    window.location = nURL;
}
function hideOverlay() {

    var element = document.querySelector("#tbl_manageschedule")
    var blockUI = KTBlockUI.getInstance(element);
    if (blockUI.blocked) {
        setTimeout(() => {
            blockUI.release();
            blockUI.destroy();
        }, 1000);
    }
}

function blockTable() {

    var element = document.querySelector("#tbl_manageschedule")
    var blockUI = new KTBlockUI(element, {
        animate: true,
        overlayClass: "bg-body",
    });
    try {
        blockUI.block();
    }
    catch (e) {
        alert(e.toString());
    }
}

function unblockTable() {

    var element = document.querySelector("#tbl_manageschedule")
    var blockUI = KTBlockUI.getInstance(element);
    try {
        if (blockUI.blocked) {
            setTimeout(() => {
                blockUI.release();
                blockUI.destroy();
            }, 1000);
        }
    }
    catch (e) {
        alert(e.toString());
    }
}


