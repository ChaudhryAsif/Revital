var ScheduleId = getParameterByName("Id") || null;
var EmployeeCode = getParameterByName("EmployeeCode") || null;
var ScheduleData = null;
const today = new Date();
const nextMonth = new Date();
nextMonth.setMonth(today.getMonth() + 1);
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hoursData = {};
if (!hoursData["Extra"]) {
    hoursData["Extra"] = [];
}

function parseDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const [day, month, year] = dateStr.split('/');
    return new Date(`${year}-${month}-${day}`);
}
function formatDate(date) {
    return date.toLocaleDateString('en-GB');
}
function getDatesGroupedByWeekday(startStr, endStr) {
    const start = moment(startStr, "DD/MM/YYYY");
    const end = moment(endStr, "DD/MM/YYYY");
    const grouped = {
        Monday: [], Tuesday: [], Wednesday: [], Thursday: [],
        Friday: [], Saturday: [], Sunday: []
    };

    if (!start.isValid() || !end.isValid()) return grouped;

    let current = start.clone();
    while (current.isSameOrBefore(end)) {
        const weekday = current.format("dddd"); // e.g. "Monday"
        grouped[weekday].push(current.format("DD/MM/YYYY")); // 🔥 always DD/MM/YYYY
        current.add(1, "day");
    }
    return grouped;
}
function formatDateToInput(date) {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
}

HRMSUtil.onDOMContentLoaded(function () {
    const datepickerOptions = {
        dateFormat: "dd/mm/yy",
        changeMonth: true,
        changeYear: true,
        yearRange: "2000:2050",
        showAnim: "fadeIn"
    };
    $j("#date-start").datepicker({
        ...datepickerOptions,
        onSelect: function (selectedDateText) {
            const [day, month, year] = selectedDateText.split('/');
            const selectedDate = new Date(year, month - 1, day);
            const nextMonthDate = new Date(selectedDate);
            nextMonthDate.setMonth(selectedDate.getMonth() + 1);
            $j("#date-end").datepicker("option", "minDate", selectedDate);
            $j("#date-end").datepicker("option", "defaultDate", nextMonthDate);
        }
    });
    $j("#date-end").datepicker(datepickerOptions);

    PopulateDropDowns(function () {
        const selectedSite = $('#site').val();
        if (selectedSite) {
            $('#site').trigger('change');
        }
    });
    PopulateDropDowns(function () {
        RenderData();
    });
    unspin();
});

function toISODate(dateObj) {
    if (!dateObj) return null;
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}
function PopulateDropDowns(cb) {

    PopulateEmployees(function () {
        cb();
    });

}
function PopulateEmployees(cb) {

    var ddEmployees = document.querySelector('#employee');
    $(ddEmployees).empty();
    var lstEmployees = (DropDownsData.Employees || []);
    var option = new Option();
    ddEmployees.appendChild(option);
    lstEmployees.forEach(function (item) {

        var option = new Option(item.FirstName + " " + item.LastName, item.EmployeeCode, false, false);
        ddEmployees.appendChild(option);
    });

    var ddEmployeesFilter = document.querySelector('#employeefilter');
    $(ddEmployeesFilter).empty();
    var lstEmployees = (DropDownsData.Employees || []);
    var option = new Option();
    ddEmployeesFilter.appendChild(option);
    lstEmployees.forEach(function (item) {

        var option = new Option(item.FirstName + " " + item.LastName, item.EmployeeCode, false, false);
        ddEmployeesFilter.appendChild(option);
    });



    var ddsitefilter = document.querySelector('#sitefilter');
    $(ddsitefilter).empty();

    // Add default option
    ddsitefilter.appendChild(new Option("-- Select Site --", "", false, false));

    var lstSitesfilter = DropDownsData.Sites || [];

    console.log(lstSitesfilter);
    lstSitesfilter.forEach(function (item) {
        var option = new Option(item.SiteName, item.Id, false, false);

        option.setAttribute('data-businessHoursJson', item.BusinessHoursJson || '');
        ddsitefilter.appendChild(option);
    });

    // After populating, re-initialize or update Select2 (if needed)
    $('#sitefilter').select2({
        placeholder: "Select Site",
        allowClear: true,
    });

    var ddSites = document.querySelector('#site');
    $(ddSites).empty();

    // Add default option
    ddSites.appendChild(new Option("-- Select Site --", "", false, false));

    var lstSites = DropDownsData.Sites || [];

    console.log(lstSites);
    lstSites.forEach(function (item) {
        var option = new Option(item.SiteName, item.Id, false, false);

        option.setAttribute('data-businessHoursJson', item.BusinessHoursJson || '');
        ddSites.appendChild(option);
    });

    // After populating, re-initialize or update Select2 (if needed)
    $('#site').select2({
        placeholder: "Select Site",
        allowClear: true,
        dropdownParent: $('#Add_Schedule_Modal')
    });

    if (cb) {
        cb()
    }

}
function showErrors(form, errors) {
    form.querySelectorAll(".messages").forEach(function (msg) {
        msg.innerHTML = "";
    });
    Object.keys(errors).forEach(function (name) {
        var input = form.querySelector('[name="' + name + '"]');
        showErrorsForInput(input, errors[name]);
    });
}
function showErrorsForInput(input, errorMessages) {
    if (!input) return;
    var messagesEl = input.closest(".mb-3, .form-group, .col-lg-3, .col-lg-6")?.querySelector(".messages");
    if (!messagesEl) return;
    messagesEl.innerHTML = errorMessages.map(function (msg) {
        return '<div class="text-danger small">' + msg + '</div>';
    }).join("");
}
function toApiDate(dateStr) {
    if (!dateStr) return null;
    const parts = dateStr.split("/");
    if (parts.length !== 3) return null;
    const day = parts[0].padStart(2, "0");
    const month = parts[1].padStart(2, "0");
    const year = parts[2];
    return `${year}-${month}-${day}`;
}

var constraints = {
    "employee": { presence: { message: "is required." } },
    "site": { presence: { message: "is required." } },
    "date-start": { presence: { message: "is required." } },
    "date-end": { presence: { message: "is required." } }
};


$(document).on('click', '#btn-createschedule', function () {

    $('#schedule-form')[0].reset();
    $('#employee').val(null).trigger('change');
    $('#site').val(null).trigger('change');
    $('#schedule-form .messages').html('');
    $(".btn-create-schedule").data('action', 'create').data('id', null);
    $('#Add_Schedule_Modal').modal('show');
    $j("#date-start").val(formatDateToInput(today));
    $j("#date-end").val(formatDateToInput(nextMonth));
});


$(document).on("click", ".btnedit", function () {
    var $self = $(this);
    var Id = $self.data("id");

    Ajax.get(sitePath + "api/ScheduleManagementAPI/GetScheduleById?Id=" + Id, function (resp) {
        if (resp.StatusCode == 200) {
            var schedule = resp.Schedule;
            console.log(schedule);
            $('#schedule-form')[0].reset();
            $('#employee').val(null).trigger('change');
            $('#schedule-form .messages').html('');
            $(".btn-create-schedule").data('action', 'create').data('id', null);
            $("#employee").val(schedule.EmployeeCode).trigger("change");
            $("#site").val(schedule.SiteId).trigger('change');
            $j("#date-start").datepicker({
                dateFormat: "dd/mm/yy"
            }).datepicker("setDate", new Date(schedule.StartDate));
            $j("#date-end").datepicker({
                dateFormat: "dd/mm/yy"
            }).datepicker("setDate", new Date(schedule.EndDate));       
            $(".btn-create-schedule").data('id', schedule.Id);
            $(".btn-create-schedule").data('action', 'update');
            $('#Add_Schedule_Modal').modal('show');
            const parsedJson = JSON.parse(schedule.EmployeeHoursJson);
            const normalizedArray = normalizeDayObjectToArray(parsedJson);
            EditDay(normalizedArray);

        } else {
            Swal.fire({
                text: "Error occurred. Please contact your system administrator.",
                icon: "error",
                buttonsStyling: false,
                confirmButtonText: "Ok",
                allowEscapeKey: false,
                allowOutsideClick: false,
                customClass: { confirmButton: "btn btn-primary" }
            });
        }
    });
});

function slotsWithinSiteHours(submittedSlots, siteBusinessHours) {
    const conflicts = [];

    if (siteBusinessHours.length === 0) {
        return { valid: false, reason: "Site business hours not configured" };
    }

    console.log(submittedSlots);

    // 🔹 Validate regular weekdays
    for (const [dayName, dayData] of Object.entries(submittedSlots)) {
        if (dayName === "Extra") continue;
        if (!dayData.open) continue;

        const siteDay = siteBusinessHours.find(d => d.day === dayName);
        if (!siteDay || !siteDay.open) {
            conflicts.push({ day: dayName, reason: "Site closed" });
            continue;
        }

        // Check slot overlaps inside the same day
        for (let i = 0; i < dayData.ranges.length; i++) {
            const slotA = dayData.ranges[i];
            if (!slotA.assigned) continue;

            const startA = moment(slotA.start, "HH:mm");
            const endA = moment(slotA.end, "HH:mm");

            // ⏱ check against all other assigned slots
            for (let j = i + 1; j < dayData.ranges.length; j++) {
                const slotB = dayData.ranges[j];
                if (!slotB.assigned) continue;

                const startB = moment(slotB.start, "HH:mm");
                const endB = moment(slotB.end, "HH:mm");

                const overlap = startA.isBefore(endB) && endA.isAfter(startB);
                if (overlap) {
                    conflicts.push({ day: dayName, reason: `Slot ${i + 1} overlaps with Slot ${j + 1}` });
                }
            }

            // ✅ Check if slot fits inside site hours
            const fitsInAnyRange = siteDay.ranges.some(r => {
                const siteStart = moment(r.start, "HH:mm");
                const siteEnd = moment(r.end, "HH:mm");
                return startA.isSameOrAfter(siteStart) && endA.isSameOrBefore(siteEnd);
            });

            if (!fitsInAnyRange) {
                conflicts.push({ day: dayName, reason: "Slot outside site hours" });
            }
        }
    }

    // 🔹 Validate Extra Days (now dates array)
    // 🔹 Validate Extra Days (now dates array)
    if (Array.isArray(submittedSlots.Extra)) {
        for (let i = 0; i < submittedSlots.Extra.length; i++) {
            const extraA = submittedSlots.Extra[i];
            if (!Array.isArray(extraA.date)) continue;

            for (const dateStrA of extraA.date) {
                const extraDateA = moment(dateStrA, "DD/MM/YYYY");
                const weekday = extraDateA.format("dddd"); // Monday, Tuesday, etc.
                const siteDay = siteBusinessHours.find(d => d.day === weekday);

                if (!siteDay || !siteDay.open) {
                    conflicts.push({ day: dateStrA, reason: "Extra day is on a closed site day" });
                    continue;
                }

                const startA = moment(extraA.start, "HH:mm");
                const endA = moment(extraA.end, "HH:mm");

                // ✅ Check if extra time fits within site hours
                const fitsSiteHours = siteDay.ranges.some(r => {
                    const siteStart = moment(r.start, "HH:mm");
                    const siteEnd = moment(r.end, "HH:mm");
                    return startA.isSameOrAfter(siteStart) && endA.isSameOrBefore(siteEnd);
                });

                if (!fitsSiteHours) {
                    conflicts.push({
                        day: dateStrA,
                        reason: `Extra day ${dateStrA} exceeds site business hours`
                    });
                }

                // 🔹 Check conflict with other Extra slots
                for (let j = i + 1; j < submittedSlots.Extra.length; j++) {
                    const extraB = submittedSlots.Extra[j];
                    if (!Array.isArray(extraB.date)) continue;

                    for (const dateStrB of extraB.date) {
                        if (dateStrA !== dateStrB) continue;

                        const startB = moment(extraB.start, "HH:mm");
                        const endB = moment(extraB.end, "HH:mm");

                        const overlap = startA.isBefore(endB) && endA.isAfter(startB);
                        if (overlap) {
                            conflicts.push({
                                day: dateStrA,
                                reason: `Extra day ${dateStrA} overlaps with another Extra slot`
                            });
                        }
                    }
                }

                // ✅ Check conflict with regular schedule for same date
                const regularDay = submittedSlots[weekday];
                if (regularDay && Array.isArray(regularDay.dates)) {
                    const sameDate = regularDay.dates.includes(dateStrA);

                    if (sameDate) {
                        for (const slot of regularDay.ranges) {
                            if (!slot.assigned) continue;
                            const slotStart = moment(slot.start, "HH:mm");
                            const slotEnd = moment(slot.end, "HH:mm");

                            const overlap = startA.isBefore(slotEnd) && endA.isAfter(slotStart);
                            if (overlap) {
                                conflicts.push({
                                    day: dateStrA,
                                    reason: `Extra day ${dateStrA} overlaps with ${weekday} schedule`
                                });
                            }
                        }
                    }
                }
            }
        }
    }


    // ✅ Final response
    if (conflicts.length > 0) return { valid: false, conflicts };
    return { valid: true };
}





$(document).on("click", ".btn-create-schedule", function () {
    const form = document.querySelector("#schedule-form");
    const errors = validate(form, constraints);
    showErrors(form, errors || {});
    if (errors) {
        Swal.fire({ text: "Please complete mandatory fields.", icon: "error" });
        return;
    }

    const scheduleId = $(this).data('id');
    const action = $(this).data('action');
    const message = action === 'update' ? "Schedule updated successfully." : "Schedule created successfully.";

    const siteDropdown = document.getElementById('site');
    const selectedOption = siteDropdown.options[siteDropdown.selectedIndex];
    let bh = selectedOption.getAttribute('data-businessHoursJson');
    if (typeof bh === 'string') {
        try { bh = JSON.parse(bh || '[]'); } catch { bh = []; }
    }
    const siteBusinessHours = bh || [];

    //const check = slotsWithinSiteHours(hoursData, siteBusinessHours);
    //if (!check.valid) {
    //    Swal.fire({
    //        text: `${check.reason}.`,
    //        icon: "warning"
    //    });
      
    //}

    const result = slotsWithinSiteHours(hoursData, siteBusinessHours);

    if (!result.valid) {
        if (result.conflicts && result.conflicts.length > 0) {
            let msg = "<ul style='text-align:left'>";
            result.conflicts.forEach(c => {
                msg += `<li><b>${c.day || ""}</b>: ${c.reason}</li>`;
            });
            msg += "</ul>";

            Swal.fire({
                icon: "warning",
                title: "Conflicts Found!",
                html: msg,
                confirmButtonText: "OK",
                confirmButtonColor: "#f39c12",
                width: 600
            });
        }
        else if (result.reason) {
            Swal.fire({
                icon: "warning",
                title: "Validation Warning",
                text: `${result.day ? result.day + ": " : ""}${result.reason}`,
                confirmButtonText: "OK",
                confirmButtonColor: "#f39c12"
            });
        }
        return;
    }


    Object.keys(hoursData).forEach(dayName => {
        const day = hoursData[dayName];
        if (day && Array.isArray(day.ranges)) {
            day.ranges.forEach((range, idx) => {
                range.slot = idx + 1;
            });
        }
    });
    const request = {
        id: scheduleId || null,
        employeeCode: $("#employee").val() ? parseInt($("#employee").val()) : null,
        employeeName: $("#employee :selected").text(),
        siteId: $("#site").val() ? parseInt($("#site").val()) : null,
        siteName: $("#site :selected").text(),
        startDate: toApiDate($("#date-start").val()),
        endDate: toApiDate($("#date-end").val()),
        employeeHoursJson: JSON.stringify(hoursData)
    };
    console.log(request);


    var url = sitePath + 'api/ScheduleManagementAPI/UpsertSchedule';
    Ajax.post(url, request, function (response) {
        if (response.StatusCode == 200) {
            Swal.fire({
                text: message,
                icon: "success",
                confirmButtonText: "Ok",
                allowOutsideClick: false
            }).then(function () {
                window.location.href = "/ScheduleManagement/Index";
            });
        } else {
            Swal.fire({
                text: "Error occurred. Please contact your system administrator.",
                icon: "error",
                confirmButtonText: "Ok"
            });
        }
    });
});

function appendSlotRow($col, day, idx, start, end, assigned, open) {
    const isExtra = (day === "Extra");
    const hasDates = hoursData[day]?.dates?.length > 0;

    // For Extra: assigned state depends on whether dates are selected
    const isAssigned = isExtra ? hasDates : Boolean(assigned);

    const checked = isAssigned ? 'checked' : '';
    const inputDisabled = (!isAssigned) ? 'disabled' : '';

    $col.append(`
        <div class="time-range mb-1 d-flex align-items-center">
            <input type="checkbox" class="form-check-input assign-slot" data-idx="${idx}" ${checked}>
            <input type="time" class="form-control form-control-sm time-input start-time"
                   data-idx="${idx}" data-field="start" value="${start}" ${inputDisabled}>
            <span class="mx-1">to</span>
            <input type="time" class="form-control form-control-sm time-input end-time"
                   data-idx="${idx}" data-field="end" value="${end}" ${inputDisabled}>
        </div>
    `);
}


$('#daysContainer').on('change', '.time-input', function () {
    const $row = $(this).closest('.day-row');
    const day = $row.data('day');
    const idx = $(this).data('idx');
    const field = $(this).data('field');
    const val = moment($(this).val(), ["HH:mm", "hh:mm A"]).format("HH:mm");
    hoursData[day].ranges[idx][field] = val;
    hoursData[day].ranges[idx].slot = idx + 1;
});


$('#daysContainer').on('change', '.assign-slot', function () {
    const $row = $(this).closest('.day-row');
    const day = $row.data('day');
    const idx = $(this).data('idx');
    const assigned = $(this).is(':checked');
    if (!hoursData[day].ranges[idx]) {
        hoursData[day].ranges[idx] = {
            start: '09:00',
            end: '17:00',
            assigned: false,
            slot: idx + 1
        };
    }

    hoursData[day].ranges[idx].assigned = assigned;

    $row.find(`.time-input[data-idx="${idx}"]`)
        .prop('disabled', !assigned);
});

$('#daysContainer').on('change', '.day-date-dropdown', function () {
    const $row = $(this).closest('.day-row');
    const day = $row.data('day');
    const selectedDates = $(this).val() || [];
    hoursData[day].dates = selectedDates;
    if (day === "Extra") {
        const hasDates = selectedDates.length > 0;
        $row.find('.assign-slot').each(function () {
            const idx = $(this).data('idx');
            if (!hoursData[day].ranges[idx]) {
                hoursData[day].ranges[idx] = {
                    start: '09:00',
                    end: '17:00',
                    assigned: false,
                    slot: idx + 1
                };
            }
            hoursData[day].ranges[idx].assigned = false;
        });
        $row.find('.time-input').prop('disabled', true);
    }
});



$(document).on("change", "#site", siteChangeHandler);
function siteChangeHandler() {
    const selectedOption = this.options[this.selectedIndex];
    let businessHoursJson = $(selectedOption).data('businesshoursjson');

    if (typeof businessHoursJson === 'string') {
        try {
            businessHoursJson = JSON.parse(businessHoursJson);
        } catch (e) {
            console.error("Invalid businessHoursJson", e);
            businessHoursJson = [];
        }
    }

    // Render UI
    renderDays(days, businessHoursJson);

    $('.day-date-dropdown').select2({
        placeholder: "Select Date(s)",
        allowClear: true,
        closeOnSelect: false,
        width: '100%'
    });

}
function renderDays(days, siteBusinessHours) {
    $('#daysContainer').empty();

    if (!Array.isArray(siteBusinessHours)) {
        siteBusinessHours = [];
    }

    const startStr = $('#date-start').val();
    const endStr = $('#date-end').val();
    const groupedDates = getDatesGroupedByWeekday(startStr, endStr);

    days.forEach(day => {
        hoursData[day] = { open: false, ranges: [], dates: [] };

        const siteDay = siteBusinessHours.find(d => d.day === day);
        const isOpen = day === "Extra" ? true : (siteDay?.open || false);
        const ranges = siteDay?.ranges || [];
        const assignedDates = siteDay?.dates || [];


        let options = '';
        if (isOpen || day === "Extra") {
            const list = (day === "Extra")
                ? getAllDatesBetween(startStr, endStr)
                : (groupedDates[day] || []);

            const source = [...new Set([...list, ...assignedDates])];

            options = source.map(value => {
                const normalized = moment(value, ["YYYY-MM-DD", "DD/MM/YYYY"]).format("DD/MM/YYYY");
                const selected = assignedDates.some(d =>
                    moment(d, ["YYYY-MM-DD", "DD/MM/YYYY"]).format("DD/MM/YYYY") === normalized
                ) ? 'selected' : '';
                return `<option value="${normalized}" ${selected}>${normalized}</option>`;
            }).join('');
        }


        const slotHtml = (isOpen && ranges.length)
            ? ranges.map((r, idx) => {
                const checked = r.assigned ? 'checked' : '';
                return `
                <div class="d-flex align-items-center gap-2 mb-1">
                  <div class="form-check">
                    <input type="checkbox" class="form-check-input assign-slot" data-idx="${idx}" ${checked}>
                  </div>
                  <input type="time" class="form-control form-control-sm w-auto time-input start-time"
                         data-idx="${idx}" data-field="start" value="${r.start}" ${r.assigned ? '' : 'disabled'}>
                  <span>to</span>
                  <input type="time" class="form-control form-control-sm w-auto time-input end-time"
                         data-idx="${idx}" data-field="end" value="${r.end}" ${r.assigned ? '' : 'disabled'}>
                </div>
              `;
            }).join('')
            : `
<div class="d-flex align-items-center gap-2 ${day !== 'Extra' ? 'text-muted' : ''}">
  <input type="checkbox" class="form-check-input assign-slot" data-idx="0" ${day !== 'Extra' && !isOpen ? 'disabled' : ''}>
  <input type="time" class="form-control form-control-sm w-auto time-input start-time" data-idx="0" data-field="start" value="00:00" disabled>
  <span>to</span>
  <input type="time" class="form-control form-control-sm w-auto time-input end-time" data-idx="0" data-field="end" value="00:00" disabled>
</div>
`;


        const dropdownHtml = `
          <select class="form-select day-date-dropdown"
                  name="day-date-dropdown-${day}"
                  data-day="${day}"
                  multiple="multiple">
            ${options}
          </select>
        `;

        $('#daysContainer').append(`
          <div class="day-row row align-items-center mb-2 p-2 border rounded ${!isOpen ? 'bg-light' : ''}" data-day="${day}">
            <div class="col-md-2 fw-bold">${day}</div>
         <div class="col-md-2">
  <div class="form-check form-switch">
  ${day === "Extra"
                ? `<input class="form-check-input open-toggle" type="checkbox" checked disabled>
     <label class="form-check-label">Open</label>`
            : `<input class="form-check-input open-toggle" type="checkbox" ${isOpen ? 'checked' : ''} disabled>
     <label class="form-check-label">Open</label>`}

  </div>
</div>

            <div class="col-md-3">
              ${dropdownHtml}
            </div>
       <div class="col-md-5 d-flex flex-wrap gap-3 time-col">

  ${slotHtml}
</div>

</div>


          </div>
        `);

        hoursData[day].open = isOpen;
        hoursData[day].ranges = ranges.map((r, idx) => ({
            start: r.start,
            end: r.end,
            assigned: r.assigned || false,
            slot: r.slot || idx + 1
        }));
        hoursData[day].dates = assignedDates;
    });

    // apply select2 to ALL generated dropdowns individually
    $('.day-date-dropdown').select2({
        placeholder: "Select Date(s)",
        allowClear: true,
        closeOnSelect: false,
        width: '100%'
    });
}

function getAllDatesBetween(startStr, endStr) {
    const dates = [];
    const start = moment(startStr, ["DD/MM/YYYY", "YYYY-MM-DD"]);
    const end = moment(endStr, ["DD/MM/YYYY", "YYYY-MM-DD"]);
    if (!start.isValid() || !end.isValid()) return dates;

    let current = start.clone();
    while (current.isSameOrBefore(end)) {
        dates.push(current.format("DD/MM/YYYY"));
        current.add(1, "day");
    }
    return dates;
}

function normalizeDayObjectToArray(dayJson) {
    if (!dayJson || typeof dayJson !== 'object') {
        dayJson = {};
    }

    const dayOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Extra'];

    return dayOrder.map((day, index) => {
        if (day === "Extra") {
            // Handle Extra as an array of objects
            const extraArray = Array.isArray(dayJson.Extra) ? dayJson.Extra : [];
            return {
                day: day,
                dayNumber: index + 1,
                open: true, // always open for Extra
                ranges: extraArray.map((r, idx) => ({
                    start: r.start || '09:00',
                    end: r.end || '17:00',
                    assigned: r.assigned !== undefined ? r.assigned : true,
                    slot: idx + 1,
                    date: r.date || ''
                })),
                date: extraArray.map(r => r.date || '')
            };
        } else {
            const entry = dayJson[day];
            const isValidEntry = entry && typeof entry === 'object';
            return {
                day: day,
                dayNumber: index + 1,
                open: isValidEntry ? !!entry.open : false,
                ranges: (isValidEntry && Array.isArray(entry.ranges)) ? entry.ranges : [],
                dates: (isValidEntry && Array.isArray(entry.dates)) ? entry.dates : []
            };
        }
    });
}

function loadBusinessHours(businessHoursJson) {
    if (typeof businessHoursJson === 'string') {
        try {
            businessHoursJson = JSON.parse(businessHoursJson);
        } catch (e) {
            console.error("Invalid BusinessHoursJson", e);
            businessHoursJson = null;
        }
    }
    if (Array.isArray(businessHoursJson) && businessHoursJson.length > 0) {
        businessHoursJson.forEach(dayObj => {
            const dayName = dayObj.day;
            const $row = $(`.day-row[data-day="${dayName}"]`);
            if ($row.length === 0) return;

            hoursData[dayName] = {
                open: dayObj.open,
                ranges: []
            };
            $row.find(".open-toggle")
                .prop("checked", dayObj.open)
                .prop("disabled", true);

            const $col = $row.find(".time-col").empty();

            if (dayObj.open && dayObj.ranges.length > 0) {
                dayObj.ranges.forEach((r, idx) => {
                    hoursData[dayName].ranges[idx] = {
                        start: r.start,
                        end: r.end,
                        assigned: r.assigned
                    };
                    appendSlotRow($col, dayName, idx, r.start, r.end, r.assigned, dayObj.open);
                });
            } else {
                hoursData[dayName].ranges[0] = {
                    start: '00:00',
                    end: '00:00',
                    assigned: false
                };
                appendSlotRow($col, dayName, 0, '00:00', '00:00', false, dayObj.open);
            }
        });
    } else {
        $(".day-row").each(function () {
            const dayName = $(this).data('day');
            hoursData[dayName] = {
                open: false,
                ranges: [{ start: '00:00', end: '00:00', assigned: false }]
            };
            $(this).find(".open-toggle")
                .prop("checked", false)
                .prop("disabled", true);

            const $col = $(this).find(".time-col").empty();
            appendSlotRow($col, dayName, 0, '00:00', '00:00', false, false);
        });
    }
}
function EditDay(businessHoursJson) {


    let hours = Array.isArray(businessHoursJson)
        ? businessHoursJson
        : JSON.parse(businessHoursJson || "[]");

    console.log(hours);
    // 🔥 Set start & end date FIRST
    if (hours.dateStart) {
        $("#date-start").val(moment(hours.dateStart, ["YYYY-MM-DD", "DD/MM/YYYY"]).format("DD/MM/YYYY"));
    }
    if (hours.dateEnd) {
        $("#date-end").val(moment(hours.dateEnd, ["YYYY-MM-DD", "DD/MM/YYYY"]).format("DD/MM/YYYY"));
    }

    // 🔥 Re-render days AFTER setting start/end
    renderDays(days, hours);

    // 🔥 Now safely apply selection
    hours.forEach(dayObj => {
        if (!dayObj.open) return;

        const $row = $(`.day-row[data-day="${dayObj.day}"]`);
        const $dropdown = $row.find('.day-date-dropdown');

        if (Array.isArray(dayObj.dates) && dayObj.dates.length > 0) {
            const formattedDates = dayObj.dates.map(d =>
                moment(d, ["YYYY-MM-DD", "DD/MM/YYYY"]).format("DD/MM/YYYY")
            );

            // ensure options exist
            formattedDates.forEach(dateVal => {
                if ($dropdown.find(`option[value="${dateVal}"]`).length === 0) {
                    $dropdown.append(`<option value="${dateVal}">${dateVal}</option>`);
                }
            });

            // ✅ select them now
            $dropdown.val(formattedDates).trigger("change");
        }
    });

    const extra = hours.find(d => d.day === "Extra");
    if (extra && extra.ranges.length > 0) {
        const startRange = $("#date-start").val() ? moment($("#date-start").val(), "DD/MM/YYYY").format("YYYY-MM-DD") : null;
        const endRange = $("#date-end").val() ? moment($("#date-end").val(), "DD/MM/YYYY").format("YYYY-MM-DD") : null;

        renderExtraDays(extra.ranges, startRange, endRange); 
    }
}

$j("#date-start").datepicker({
    dateFormat: "dd/mm/yy",
    onSelect: function () {
        validateDates();
    }
});

$j("#date-end").datepicker({
    dateFormat: "dd/mm/yy",
    onSelect: function () {
        validateDates();
    }
});

function validateDates() {
    const startStr = $("#date-start").val();
    const endStr = $("#date-end").val();

    const startDate = parseDate(startStr);
    const endDate = parseDate(endStr);

    if (startDate && endDate && endDate < startDate) {
        Swal.fire({
            icon: 'warning',
            title: 'Invalid Date Range',
            text: 'End date must be greater than to Start date',
            confirmButtonText: 'OK'
        });
        $("#date-end").val(startStr);
    }

    const selectedSite = $('#site').val();
    if (selectedSite) {
        $('#site').trigger('change');
    }
}


$('#daysContainer').on('click', '.add-slot', function () {
    const day = $(this).data('day');
    if (day !== "Extra") return;

    const ranges = hoursData[day].ranges;
    const newIdx = ranges.length;

    ranges.push({ start: '00:00', end: '00:00', assigned: true, slot: newIdx + 1 });

    const $col = $(`.day-row[data-day="${day}"] .time-col`);
    appendSlotRow($col, day, newIdx, '00:00', '00:00', true, true);
});


///Extra days
$(document).on("click", "#btnAddExtraDay", function () {
    const index = hoursData["Extra"].length;

    const $extraRow = $(`
        <div class="extra-day-row row align-items-center mb-2 p-2 border rounded bg-light" data-index="${index}">
            <div class="col-md-2 fw-bold">Extra Day ${index + 1}</div>
            <div class="col-md-2 text-end">
                <button type="button" class="btn btn-sm btn-danger remove-extra-day">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
            <div class="col-md-3">
                  <select class="form-control extra-date" multiple="multiple"></select>
            </div>
            <div class="col-md-5 d-flex align-items-center gap-2">
                <input type="checkbox" class="form-check-input extra-assigned" checked>
                <input type="time" class="form-control form-control-sm w-auto extra-start" value="09:00">
                <span>to</span>
                <input type="time" class="form-control form-control-sm w-auto extra-end" value="17:00">
            </div>       
        </div>
    `);

    $("#extraDaysContainer").append($extraRow);

    hoursData["Extra"].push({
        date: [],
        start: "09:00",
        end: "17:00",
        assigned: true
    });

    // Populate dropdown with all dates in your date range
    const $dropdown = $extraRow.find(".extra-date");
    const startStr = $("#date-start").val();
    const endStr = $("#date-end").val();

    populateDateDropdown($dropdown, startStr, endStr);
    $dropdown.select2({
        placeholder: "Select Date(s)",
        allowClear: true,
        closeOnSelect: false,
        width: '100%'
    }).trigger('change');
 
});

// Populate function
function populateDateDropdown($dropdown, startStr, endStr) {
    const start = moment(startStr, "DD/MM/YYYY");
    const end = moment(endStr, "DD/MM/YYYY");

    $dropdown.empty();

    if (!start.isValid() || !end.isValid()) return;

    let current = start.clone();
    while (current.isSameOrBefore(end, 'day')) {
        const dateStr = current.format("DD/MM/YYYY");
        $dropdown.append(`<option value="${dateStr}">${dateStr}</option>`);
        current.add(1, "day");
    }
}

$(document).on("change", ".extra-day-row .extra-date, .extra-day-row .extra-start, .extra-day-row .extra-end, .extra-day-row .extra-assigned", function () {
    const $row = $(this).closest(".extra-day-row");
    const index = $row.data("index");

    const selectedDates = $row.find(".extra-date").val() || []; // array of selected dates
    console.log(selectedDates);

    const start = $row.find(".extra-start").val();
    const end = $row.find(".extra-end").val();
    const assigned = $row.find(".extra-assigned").is(":checked");

    if (!hoursData["Extra"][index]) {
        hoursData["Extra"][index] = {};
    }

    hoursData["Extra"][index] = {
        date: selectedDates, // array
        start: start,
        end: end,
        assigned: assigned
    };
});


$(document).on("click", ".remove-extra-day", function () {
    const $row = $(this).closest(".extra-day-row");
    const index = $row.data("index");
    hoursData["Extra"].splice(index, 1);
    $row.remove();

    $("#extraDaysContainer .extra-day-row").each(function (i) {
        $(this).attr("data-index", i);
        $(this).find(".fw-bold").text(`Extra Day ${i + 1}`);
    });
});

function renderExtraDays(extraArray, startRange, endRange) {
    console.log(extraArray);

    $("#extraDaysContainer").empty();
    if (!Array.isArray(extraArray)) return;

    extraArray.forEach((extra, index) => {
        const $extraRow = $(`
            <div class="extra-day-row row align-items-center mb-2 p-2 border rounded bg-light" data-index="${index}">
                <div class="col-md-2 fw-bold">Extra Day ${index + 1}</div>
                <div class="col-md-2 text-end">
                    <button type="button" class="btn btn-sm btn-danger remove-extra-day">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
                <div class="col-md-3">
                    <select class="form-control extra-date" multiple="multiple"></select>
                </div>
                <div class="col-md-5 d-flex align-items-center gap-2">
                    <input type="checkbox" class="form-check-input extra-assigned" ${extra.assigned ? 'checked' : ''}>
                    <input type="time" class="form-control form-control-sm w-auto extra-start" value="${extra.start || '09:00'}">
                    <span>to</span>
                    <input type="time" class="form-control form-control-sm w-auto extra-end" value="${extra.end || '17:00'}">
                </div>
            </div>
        `);

        $("#extraDaysContainer").append($extraRow);

        const $dropdown = $extraRow.find(".extra-date");

        if (startRange && endRange) {
            let current = moment(startRange, "YYYY-MM-DD");
            const end = moment(endRange, "YYYY-MM-DD");
            while (current.isSameOrBefore(end)) {
                const formatted = current.format("DD/MM/YYYY");
                const selected = extra.date && extra.date.includes(formatted) ? "selected" : "";
                $dropdown.append(`<option value="${formatted}" ${selected}>${formatted}</option>`);
                current.add(1, "days");
            }
        }

        $dropdown.select2({
            placeholder: "Select Date(s)",
            allowClear: true,
            closeOnSelect: false,
            width: '100%'
        });

        $dropdown.on("change", function () {
            hoursData["Extra"][index].date = $(this).val() || [];
        });

        hoursData["Extra"][index] = extra;
    });
}


