let datepickerOptions = null;
var _EmployeeId = getParameterByName("EmployeeId") || null;
var _EmployeeCode = getParameterByName("EmployeeCode") || null;
var _EmployeeData = null;
HRMSUtil.onDOMContentLoaded(function () {
    datepickerOptions = {
        dateFormat: "dd/mm/yy",
        changeMonth: true,
        changeYear: true,
        yearRange: "1950:2050",
        showAnim: "fadeIn"
    };
    const today = new Date();
    const twoMonthsBefore = new Date(today);
    twoMonthsBefore.setMonth(today.getMonth() - 2);
    const twoMonthsAfter = new Date(today);
    twoMonthsAfter.setMonth(today.getMonth() + 2);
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




    registerEventListners.init();
    InitializeDatePickers.init();
    PopulateDropDowns(function () {
        loadData(function () {
            LoadLeaves(function () {
                LoadUpcomingOcassions(function () {
                    LoadBio();
                })
            });
        });
    });

    [].slice.call(document.querySelectorAll('.tabs')).forEach(function (el) {
        new CBPFWTabs(el);
    });
    RenderData();
    hideSpinner();
});



function loadData(cb) {
    var url = sitePath + "api/EmployeeAPI/GetEmployeeByEmpCode?EmployeeCode=" + parseInt(_EmployeeCode);
    Ajax.get(url, function (resp) {
        if (resp.StatusCode == 200) {

          
            _EmployeeData = resp.Employee;
            console.log(_EmployeeData);
            $(".btn-basic-details").data("id", _EmployeeData.Id);
            $(".btn-basic-details").data("employeecode", _EmployeeData.EmployeeCode);
            $(".btn-employment-details").data("id", _EmployeeData.Id);
            $(".btn-employment-details").data("employeecode", _EmployeeData.EmployeeCode);
            $("#profile-picture").attr("src", _EmployeeData.ProfilePhotoUrl);
            $("#user-fullname").text(_EmployeeData.FirstName + " " + _EmployeeData.LastName);
            $("#user-dob").text(FormatDate(_EmployeeData.DOB) + " (" + calculateAge(FormatDate(_EmployeeData.DOB)) + " years old)");
            $("#user-email").text(_EmployeeData.Email);
            $("#user-position").text(_EmployeeData.PositionName);
            $("#user-employmentstatus").text(_EmployeeData.EmploymentStatus);

            try {
                var Departments = JSON.parse(_EmployeeData.DepartmentName);

                var DepartmentNames = Departments.map(function (item) {
                    return item.name;
                }).join(", ");

            }
            catch {

            }

            $("#user-department").text(DepartmentNames);


            var Sites = JSON.parse(_EmployeeData.SiteName);

            var siteNames = Sites.map(function (item) {
                return item.name;
            }).join(", ");

            $("#user-site").text(siteNames);
            $("#user-hire-date").text(FormatDate(_EmployeeData.HiringDate));
            $("#user-direct-manager").text(_EmployeeData.ManagerName);
            $("#user-level").text(_EmployeeData.EmploymentLevel);
            $("#date-of-acceptance").text(FormatDate(_EmployeeData.AcceptanceDate));

            $("#user-alter-email").text(_EmployeeData.AlternativeEmail);
            $("#user-office-phone").text(_EmployeeData.PhoneNumber);
            $("#user-mobile").text(_EmployeeData.PhoneNumber);
            $("#user-country").text(_EmployeeData.Country);
            $("#user-address").text(_EmployeeData.Address);
            $("#user-city").text(_EmployeeData.City);
            $("#user-zip-code").text(_EmployeeData.PostalCode);

            if (_EmployeeData.Status == 2) {
                var notifybutton = document.getElementById("btn-notify-user");

                notifybutton.classList.toggle('d-none')
            }

            if (cb) {
                cb()
            }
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
function calculateAge(dob) {
    if (!dob) {
        return ""; 
    }
    const birthDate = new Date(dob);
    if (isNaN(birthDate.getTime())) {
        return null;
    }

    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
    }
    return age;
}

function LoadLeaves(cb) {
    var url = sitePath + "api/LeavesAPI/GetLeavesByEmpCode?EmployeeCode=" + _EmployeeCode;
    Ajax.get(url, function (resp) {
        if (resp.StatusCode == 200) {
            var Leaves = resp.Leaves;
            var container = document.getElementById("leaves-data");
            container.innerHTML = ""; // Clear existing content


            if (Leaves.length === 0) {
                // Append "no records" message
                container.innerHTML = `
                    <div class="row mt-5">
                        <div class="mt-3 text-center mb-0 font-18 text-primary">
                            <i class="fa fa-info-circle mr-1"></i> We couldn't find any records.
                        </div>
                    </div>`;
            } else {
                // Create table and populate rows
                var tableHtml = `
                    <div style="overflow-x: auto;">
                        <table class="table table-bordered table-striped table-hover" style="min-width: 600px; width: 100%;">
                            <thead class="thead-dark">
                                <tr>
                                    <th>Leave Type</th>
                                    <th>Start Date</th>
                                    <th>End Date</th>
                                    <th>Total Days</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>`;

                Leaves.forEach(function (leave) {
                    tableHtml += `
                        <tr>
                            <td>${leave.LeaveTypeName}</td>
                            <td>${FormatDate(leave.StartDate)}</td>
                            <td>${FormatDate(leave.EndDate)}</td>
                            <td>${leave.TotalDays}</td>
        <td>${formatLeaveStatus(leave.LeaveStatusId, leave.LeaveStatusName)}</td>
                        </tr>`;
                });

                tableHtml += `</tbody></table></div>`;
                container.innerHTML = tableHtml;
            }

            if (cb) {
                cb()
            }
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

function LoadUpcomingOcassions(cb) {
    var url = sitePath + "api/StatsAPI/GetBirthDayList";
    Ajax.get(url, function (resp) {
        if (resp.StatusCode == 200) {
            var BirthDayList = resp.BirthDayList;

            var container = document.getElementById("upcoming-occasions");
            container.innerHTML = ""; // Clear existing content

            if (!BirthDayList || BirthDayList.length === 0) {
                container.innerHTML = `
            <div class="row mt-5">
                <div class="mt-3 text-center mb-0 font-18 text-primary">
                    <i class="fa fa-info-circle mr-1"></i> We couldn't find any records.
                </div>
            </div>`;
                return;
            }

            var tableHtml = `
                    <div style="overflow-x: auto;">
                        <table class="table table-bordered table-striped table-hover" style="min-width: 600px; width: 100%;">
                            <thead class="thead-dark">
                                <tr>
                                    <th>Employee Name</th>
                                    <th>Event Date</th>
                                    <th>Event Type</th>
                                </tr>
                            </thead>
                            <tbody>`;

            BirthDayList.forEach(function (item) {
                tableHtml += `
                        <tr>
                            <td>${item.EmployeeName}</td>
                            <td>${FormatDate(item.EventDate)}</td>
                            <td><span class="badge py-3 px-4 fs-7 badge-light-info">${item.EventType}</span></td>
                        </tr>`;
            });

            tableHtml += `</tbody></table></div>`;
            container.innerHTML = tableHtml;

            if (cb) {
                cb()
            }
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

function formatLeaveStatus(statusId, statusName) {
    let badgeClass = "badge-light-secondary"; // default

    if (statusId == 1) badgeClass = "badge-light-warning";
    else if (statusId == 2) badgeClass = "badge-light-success";
    else if (statusId == 3) badgeClass = "badge-light-danger";

    return `<span class="badge py-3 px-4 fs-7 ${badgeClass}">${statusName}</span>`;
}

var InitializeDatePickers = function () {
    return {
        init: function () {
            $j("#dob").datepicker(datepickerOptions);
            $j("#on-boarding-date").datepicker(datepickerOptions);
            $j("#probation-from").datepicker(datepickerOptions);
            $j("#probation-to").datepicker(datepickerOptions);
            $j("#acceptance-date").datepicker(datepickerOptions);
            $j("#graduation-date").datepicker(datepickerOptions);
            $j("#issue-date").datepicker(datepickerOptions);
            $j("#expiration-date").datepicker(datepickerOptions);
            $j("#registration-date").datepicker(datepickerOptions);
            $j("#hiring-date").datepicker(datepickerOptions);

        }
    }
}();
// format date to DD-MMM-YYYY
function FormatDate(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-GB', {
        day: '2-digit', month: 'short', year: 'numeric'
    });
}


function generateNext7DaysSchedule(row) {
    const employeeHours = JSON.parse(row.EmployeeHoursJson || '{}');
    const result = [];
    const today = new Date();

    for (let i = 0; i < 7; i++) {
        const date = new Date(today);
        date.setDate(today.getDate() + i);

        const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
        const dayShort = date.toLocaleDateString('en-GB', { weekday: 'short' });
        const dateStr = date.toLocaleDateString('en-GB');

        let status = 'Off';
        let timeRange = '';

        // 🔑 1. Check Extra overrides
        const extraMatches = (employeeHours.Extra || []).filter(e =>
            Array.isArray(e.date) &&
            e.date.includes(dateStr) &&
            e.assigned
        );

        if (extraMatches.length > 0) {
            status = 'Working';
            timeRange = extraMatches
                .map(e => `${formatTimeToAmPm(e.start)} – ${formatTimeToAmPm(e.end)}`)
                .join('<br>');
        } else {
            // 🔑 2. Fall back to weekday schedule
            const daySchedule = employeeHours[dayName];
            if (daySchedule && daySchedule.open) {
                const assignedRanges = (daySchedule.ranges || []).filter(r => r.assigned);

                const hasDateOverrides = Array.isArray(daySchedule.dates) && daySchedule.dates.length > 0;
                const isDateSelected = hasDateOverrides
                    ? daySchedule.dates.includes(dateStr)
                    : true;

                if (assignedRanges.length > 0 && isDateSelected) {
                    status = 'Working';
                    timeRange = assignedRanges
                        .map(r => `${formatTimeToAmPm(r.start)} – ${formatTimeToAmPm(r.end)}`)
                        .join('<br>');
                }
            }
        }

        result.push({
            date: dateStr,
            dayName: dayShort,
            status,
            time: timeRange
        });
    }

    return result;
}




function getDayColumns() {
    const today = new Date();
    const cols = [
        { title: 'Employee Name', data: 'EmployeeName', className: 'all nowrap' },
        { title: 'Site', data: 'SiteName', className: 'all nowrap' }
    ];

    for (let i = 0; i < 7; i++) {
        const date = new Date(today);
        date.setDate(today.getDate() + i);
        const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
        const dateStr = date.toLocaleDateString('en-GB');

        cols.push({
            title: `${dayName}<br>${dateStr}`,
            data: null,
            className: 'text-center',
            render: function (data, type, row) {
                const days = generateNext7DaysSchedule(row);
                const d = days[i];
                let badgeClass = 'secondary';

                if (d.status === 'Working') badgeClass = 'success';
                else if (d.status === 'Off') badgeClass = 'danger';

                return `<span class="badge bg-${badgeClass} text-white fw-bold">
                            ${d.status}
                        </span>
                        ${d.time ? `<div class="small">${d.time}</div>` : ''}`;
            }
        });
    }
    return cols;
}

// Render DataTable
var RenderData = function () {
    $("#tbl_manageschedule").DataTable({
        searching: false,
        ordering: false,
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
        columns: getDayColumns(),
        iDisplayLength: 10,
        bDestroy: true,
        bServerSide: true,
        sAjaxSource: sitePath + "api/ScheduleManagementAPI/GetScheduleEmployeeProfile",
        fnServerData: function (sSource, aoData, fnCallback) {
            blockTable();
            var queryData = getScheduleFilters();
            aoData.forEach(function (item) {
                queryData[item.name] = item.value;
            });
            queryData.SortCol = queryData["mDataProp_" + queryData.iSortCol_0];
            Ajax.post(sSource, queryData, function (data) {
                if (data) {
                    console.log(data)
                    fnCallback(data);
                } else {
                    fnCallback();
                }
            });
        },
        fnDrawCallback: function () {
            unblockTable();
            hideOverlay();
        }
    });
};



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
    filter.EmployeeCode = [];
    if (typeof _EmployeeCode !== 'undefined' && _EmployeeCode !== null && _EmployeeCode !== '') {
        filter.EmployeeCode.push(parseInt(_EmployeeCode));
    }
    filter.StartDate = convertToISO($("#startdate").val());
    filter.EndDate = convertToISO($("#enddate").val());
    console.log("Schedule Filter:", filter);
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