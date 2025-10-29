
var calendarEl = $('#calendar');
var PlannedSchedule = null;
var AllEmployees = null;
HRMSUtil.onDOMContentLoaded(function () {
    calendar.render();
    // add class to style the center content of headertoolbar
    $('.fc-toolbar-chunk > div').addClass('fc-center');
    $('.fc-AddSchedule-button').addClass('fc-button-active');


    PopulateEmployees(function () {
        GetResources();
    });

    //if (hasRole(4) && globalRoles.length == 1) {
    //    $('#employee').attr("disabled", "disabled")
    //}
    unspin();

});

function PopulateEmployees(cb) {

    var ddEmployees = document.querySelector('#employee');
    $(ddEmployees).empty();
    var lstEmployees = (DropDownsData.Employees || []);
    AllEmployees = lstEmployees;
    var option = new Option();
    ddEmployees.appendChild(option);
    lstEmployees.forEach(function (item) {
        var option = new Option(item.FirstName + " " + item.LastName, item.EmployeeCode, false, false);
        ddEmployees.appendChild(option);
    });


    var ddSites = document.querySelector('#site');
    $(ddSites).empty();
    var lstSites = (DropDownsData.Sites || []);
    AllSites = lstSites;
    var option = new Option();
    ddSites.appendChild(option);
    lstSites.forEach(function (item) {
        var option = new Option(item.SiteName, item.Id, false, false);
        ddSites.appendChild(option);
    });

    if (cb) {
        cb()
    }

}

$('#btn_search').click(function () {

    calendar.removeAllEvents();

    GetResources();


});
$('#btn_clear').click(function () {

    //clearSearchState();
    var nURL = window.location.href.replace(/([&\?]SaveState=true*$|key=val&|[?&]key=val(?=#))/, '');
    window.onbeforeunload = null;
    window.location = nURL.split("?")[0];

});

// Var Function to Hold FullCalendar 
var calendar = new FullCalendar.Calendar(calendarEl[0], {
    schedulerLicenseKey: 'GPL-My-Project-Is-Open-Source',
    timeZone: 'local',
    firstDay: 1, //set moday as start day of week
    themeSystem: 'bootstrap',
    initialView: 'dayGridMonth',
    resourceOrder: 'position',
    expandRows: true,
    selectable: false,
    height: 'auto',
    editable: false,
    droppable: false,
    eventOverlap: true, // Allow events to overlap in the same column
    dayMaxEventRows: true,
    eventColor: '#428bca',
    eventDisplay: 'auto',
    contentHeight: 800,
    headerToolbar: {
        right: '',
        center: 'prev,backwardButton,title,forwardButton,next', //center top will contain previous next and the title as name of month
        left: 'today resourceTimelineDay dayGridMonth' /*dayGridWeek*/
    },
    buttonIcons: {
        prev: 'chevrons-left',
        next: 'chevrons-right',
        backwardButton: 'chevron-left',
        forwardButton: 'chevron-right'
    },
    buttonText: {
        resourceTimelineDay: 'Day',
        dayGridMonth: 'Month',
        //resourceTimelineWeek: 'Week',
    }, "eventTimeFormat": { hour: 'numeric', minute: '2-digit', hour12: true },

    views: { //Number of views
        //resourceTimelineWeek: {
        //    buttonText: "Week",
        //    type: 'resourceTimeline',
        //    displayEventTime: true,
        //    duration: { weeks: 1 },
        //    slotDuration: { days: 1 },
        //    dayMaxEventRows: 6,
        //    titleFormat: function (date) {

        //        const startDate = moment(date.start);
        //        const endDate = moment(date.end);
        //        if (startDate.month() === endDate.month()) {
        //            return startDate.format("MMM DD") + " - " + endDate.format("DD, YYYY");
        //        } else {
        //            return startDate.format("MMM DD") + " - " + endDate.format("MMM DD, YYYY");
        //        }
        //    },
        //    slotLabelFormat: {
        //        day: 'numeric',
        //        weekday: 'short'
        //    },
        //},
        resourceTimelineDay: {
            duration: { day: 1 },
            slotDuration: '1:00',
            slotLabelInterval: '1:00'
        },
    },
    resourceAreaColumns: [
        {
            field: 'title',
            headerContent: 'Employee'
        }
    ],
    resourceAreaWidth: "250px",
    customButtons: {

        backwardButton: {
            icon: 'chevron-left',
            click: function () {

                calendar.gotoDate(moment(calendar.view.currentEnd).add(- 2, "days").toDate());
                calendar.setOption('firstDay', calendar.view.currentStart.getDay() - 1);
                calendar.removeAllEvents();

                Calendardateschange();
            }
        },
        forwardButton: {
            icon: 'chevron-right',
            click: function () {
                calendar.gotoDate(moment(calendar.view.currentStart).add(1, "days").toDate());
                calendar.setOption('firstDay', calendar.view.currentStart.getDay() + 1);
                calendar.removeAllEvents();

                Calendardateschange();
            }
        },
        prev: {
            click: function () {

                var currentView = calendar.view.type;

                //if (currentView == "resourceTimelineWeek") {

                //    calendar.gotoDate(moment(calendar.view.currentEnd).add(- 8, "days").toDate());
                //    calendar.setOption('firstDay', calendar.view.currentStart.getDay() - 7);
                //}

                if (currentView == "resourceTimelineDay") {

                    calendar.gotoDate(moment(calendar.view.currentEnd).add(- 2, "days").toDate());
                    calendar.setOption('firstDay', calendar.view.currentStart.getDay() - 1);
                }
                else if (currentView == "dayGridMonth") {

                    calendar.gotoDate(moment(calendar.view.currentEnd).add(-1, "days").add(- 1, "months").toDate());
                    calendar.setOption('firstDay', calendar.view.currentStart.getMonth() - 1);
                }
                calendar.removeAllEvents();
                Calendardateschange();
            }
        },
        next: {
            click: function () {

                var currentView = calendar.view.type;

                //if (currentView == "resourceTimelineWeek") {
                //    calendar.gotoDate(moment(calendar.view.currentStart).add(7, "days").toDate());
                //    calendar.setOption('firstDay', calendar.view.currentStart.getDay() + 7);
                //}
                if (currentView == "resourceTimelineDay") {

                    calendar.gotoDate(moment(calendar.view.currentStart).add(1, "days").toDate());
                    calendar.setOption('firstDay', calendar.view.currentStart.getDay() + 1);
                }
                else if (currentView == "dayGridMonth") {

                    calendar.gotoDate(moment(calendar.view.currentEnd).add(-1, "days").add(1, "months").toDate());
                    calendar.setOption('firstDay', calendar.view.currentStart.getMonth() + 1);
                }

                calendar.removeAllEvents();
                Calendardateschange();
            },
        },
    },
    // This function is called after an external event is dropped onto the calendar
    eventReceive: function (info) {

        var event = calendar.getEventById(info.event.id);

        if (event) {
            event.remove();
        }
    },
    eventDidMount: function (info) {
        const el = info.el;
        const props = info.event.extendedProps;
        console.log(info);
        const employeeName = info.event.extendedProps.EmployeeName?.trim() || "N/A";
        const siteName = info.event.extendedProps.SiteName?.trim() || "N/A";

        const eventStart = moment(info.event.start).format("DD/MM/YYYY hh:mm A");
        const eventEnd = moment(info.event.end).format("DD/MM/YYYY hh:mm A");

        const tooltipHtml = `
    <div class="tooltip-custom-body">
      <div class="tooltip-custom-content">
        <div class="tooltip-row"><strong>Employee:</strong> ${employeeName}</div>
        <div class="tooltip-row"><strong>Site:</strong> ${siteName}</div>
        <div class="tooltip-row"><strong>Start:</strong> ${eventStart}</div>
        <div class="tooltip-row"><strong>End:</strong> ${eventEnd}</div>
      </div>
    </div>
  `;

        // Dispose any previous popover to avoid duplicates
        $(el).popover('dispose');

        $(el).popover({
            container: 'body',
            placement: 'top',
            trigger: 'hover',
            html: true,
            content: tooltipHtml,
            fallbackPlacement: 'auto',
        });
    },

 
    // Callback function when Calendar view is changed or called.
    viewDidMount: function (info) {

        if (info.view.type === 'dayGridMonth' || info.view.type === 'resourceTimelineDay') {
            $('.fc-backwardButton-button').remove();
            $('.fc-forwardButton-button').remove();
        }
        else {
            $(".fc-backwardButton-button, .fc-forwardButton-button").show();
        }

    },
    datesSet: function (info) {
        if (info.view.type === 'dayGridMonth' || info.view.type === 'resourceTimelineDay') {
            $('.fc-backwardButton-button').remove();
            $('.fc-forwardButton-button').remove();
        }
        else {
            $(".fc-backwardButton-button, .fc-forwardButton-button").show();
        }

    },
    eventOverlap: function (stillEvent, movingEvent) {
        //  Check if the overlapping event is an event and existing event is Background event.
        if ((calendar.view.type != 'resourceTimelineDay')) {
            // Remove the still event
            // stillEvent.remove();
        }
        return true;
    },
});


$(document).on('click', '#calendar .fc-center h2', function (e) {

    var fpId = "tempFlatpicker";
    var $hiddenFp = $('<input type="hidden" id="' + fpId + '">');

    // Initialize Flatpicker on the hidden input element
    $hiddenFp.flatpickr();

    flatpickr($hiddenFp, {
        dateFormat: 'd M Y',
        defaultDate: new Date(),
        locale: {
            firstDayOfWeek: 1 // 0 for Sunday, 1 for Monday, etc.
        },
        onReady: (selectedDate, dateStr, instance) => {

            instance.setDate(calendar.view.currentStart);
        },
        onChange: (selectedDate, dateStr, instance) => {

            var changedDate = new Date(selectedDate);
            calendar.gotoDate(changedDate);
        },
    }).open();

    $('.flatpickr-calendar').css({ left: e.pageX - 60, top: e.pageY + 17 });
});

function Calendardateschange() {


    showSpinner();
    GetPlannedSchedulebyEmployeeId();

    if (calendar.view.type === 'dayGridMonth' || calendar.view.type === 'resourceTimelineDay') {
        $('.fc-backwardButton-button').remove();
        $('.fc-forwardButton-button').remove();
    }
    else {
        $(".fc-backwardButton-button, .fc-forwardButton-button").show();
    }


}


// Function to remove all planned events from calendar
function RemoveAllPlannedEventsfromCalendar() {

    // Find all events which are Planned
    var eventsToRemove = calendar.getEvents().filter(function (event) {
        return event.extendedProps.IsPlannedSchedule === true;
    });

    if (eventsToRemove) {
        eventsToRemove.forEach(function (event) {
            event.remove();
        });
    }
}

function GetResources() {
    var SelectedEmployeeCodes = $('#employee').find('option:selected').val() || null;

    var resources = [];

    if (SelectedEmployeeCodes == null) {
        AllEmployees.forEach(function (item) {
            var resource = {
                id: item.EmployeeCode,
                title: item.FirstName + " " + item.LastName,
            };
            resources.push(resource);
        });

    }
    else {

        var SelectedEmployees = AllEmployees.filter(function (item) {
            return item.EmployeeCode === SelectedEmployeeCodes;
        });

        SelectedEmployees.forEach(function (item) {
            var resource = {
                id: item.EmployeeCode,
                title: item.FirstName + " " + item.LastName,
            };
            resources.push(resource);
        });


    }


    // Set the resources for FullCalendar
    calendar.setOption('resources', resources);
    calendar.render();
    //renderList(resources);
    GetPlannedSchedulebyEmployeeId();
}

function GetPlannedSchedulebyEmployeeId() {
    showSpinner()
    PlannedSchedule = null;
    var EmployeeCode = EmplId; //($('#employee').find('option:selected').val() != '' && $('#employee').find('option:selected').val() != null && $('#employee').find('option:selected').val() != 0) ? parseInt( $('#employee').find('option:selected').val()) : null;
    var ScheduleFilter = {};
    ScheduleFilter.EmployeeCode = EmployeeCode;
    ScheduleFilter.SiteId = ($('#site').find('option:selected').val() != null && $('#site').find('option:selected').val() != "") ? parseInt($('#site').find('option:selected').val()) : null;

    var fromDate = moment(calendar.view.activeStart).format("yyyy-MM-DDTHH:mm:ss");
    var toDate = moment(calendar.view.activeEnd).format("yyyy-MM-DDTHH:mm:ss");

    var Datefrom = moment(fromDate).format("YYYY-MM-DD");
    var Dateto = moment(toDate).format("YYYY-MM-DD");

    ScheduleFilter.StartDate = Datefrom;
    ScheduleFilter.EndDate = Dateto;


    var url = sitePath + 'api/ScheduleManagementAPI/GetSupervisorsSchedule';

    if (ScheduleFilter != undefined) {

        Ajax.post(url, ScheduleFilter, function (response) {

            if (response.StatusCode == 200 && response.Data.length > 0) {

                PlannedSchedule = response.Data; // Global variable to hold plannedSchedule.
                console.log(PlannedSchedule);
                PopulatePlannedScheduleinCalendar();

            }
            else if (response.StatusCode == 200 && response.Data.length == 0) {

                Swal.fire({
                    text: "Schedule not found for selected employee.",
                    icon: "info",
                    buttonsStyling: false,
                    confirmButtonText: "Ok",
                    allowOutsideClick: false,
                    customClass: {
                        confirmButton: "btn btn-primary"
                    }
                });

                PopulatePlannedScheduleinCalendar();

            }
            else {
                Swal.fire({
                    text: "Error Occured. Contact with your system administrator.",
                    icon: "error",
                    buttonsStyling: false,
                    confirmButtonText: "Ok",
                    allowOutsideClick: false,
                    customClass: {
                        confirmButton: "btn btn-primary"
                    }
                });
                RemoveAllPlannedEventsfromCalendar();
            }
            if (calendar.view.type != 'resourceTimelineDay') {
            }
        });
    }
}

function isValidTime(timeStr) {
    return typeof timeStr === 'string' && /^\d{2}:\d{2}$/.test(timeStr);
}
function PopulatePlannedScheduleinCalendar() {
    showSpinner();

    const addedEventIds = new Set();

    if (!Array.isArray(PlannedSchedule) || PlannedSchedule.length === 0) {
        console.warn("PlannedSchedule is empty or invalid.");
        hideSpinner();
        return;
    }

    PlannedSchedule.forEach(function (item) {
        const employeeName = item.EmployeeName ?? 'Unnamed';
        const siteName = item.SiteName ?? 'No Site';

        if (!item.EmployeeHoursJson) return;

        let hours;
        try {
            hours = JSON.parse(item.EmployeeHoursJson);
        } catch (e) {
            console.error("Invalid EmployeeHoursJson:", item.EmployeeHoursJson, e);
            return;
        }

        // ✅ Handle Extra days first
        if (Array.isArray(hours.Extra)) {
            hours.Extra.forEach((extra, extraIndex) => {
                if (!Array.isArray(extra.date)) return;

                extra.date.forEach(dateStr => {
                    const date = moment(dateStr, "DD/MM/YYYY");
                    if (!date.isValid()) return;

                    if (!isValidTime(extra.start) || !isValidTime(extra.end)) return;

                    const start = moment(`${date.format('YYYY-MM-DD')}T${extra.start}`);
                    const endMoment = moment(`${date.format('YYYY-MM-DD')}T${extra.end}`);

                    const eventId = `${item.EmployeeCode}-Extra-${extraIndex}-${date.format('YYYYMMDD')}`;
                    if (!addedEventIds.has(eventId)) {
                        addedEventIds.add(eventId);

                        calendar.addEvent({
                            id: eventId,
                            resourceId: item.EmployeeCode,
                            title: `${employeeName} | ${siteName} | ${start.format('hh:mm A')} - ${endMoment.format('hh:mm A')}`,
                            start: start.toISOString(),
                            end: endMoment.toISOString(),
                            backgroundColor: '#428bca',
                            borderColor: '#428bca',
                            textColor: 'white',
                            display: 'block',
                            extendedProps: {
                                EmployeeName: employeeName,
                                SiteName: siteName,
                                Extra: true
                            }
                        });
                    }
                });
            });
        }

        // ✅ Handle regular weekdays
        const startDate = moment(item.StartDate);
        const endDate = moment(item.EndDate);
        let current = moment(startDate);

        while (current.isSameOrBefore(endDate, 'day')) {
            const dayName = current.format('dddd'); // e.g. "Monday"
            const dayData = hours[dayName];
            const dateKey = `${item.EmployeeCode}-${current.format('YYYYMMDD')}`;

            if (!dayData) {
                current.add(1, 'day');
                continue;
            }

            if (dayData.open && Array.isArray(dayData.ranges) && dayData.ranges.length > 0) {
                const hasAssignedRanges = dayData.ranges.some(r => r.assigned);
                const isDateSelected = Array.isArray(dayData.dates) &&
                    dayData.dates.includes(current.format("DD/MM/YYYY"));

                if (hasAssignedRanges && isDateSelected) {
                    dayData.ranges.forEach(range => {
                        if (range.assigned && isValidTime(range.start) && isValidTime(range.end)) {
                            const start = moment(`${current.format('YYYY-MM-DD')}T${range.start}`);
                            const endMoment = moment(`${current.format('YYYY-MM-DD')}T${range.end}`);

                            const dailyEventId = `${dateKey}-${range.slot}`;
                            if (!addedEventIds.has(dailyEventId)) {
                                addedEventIds.add(dailyEventId);

                                calendar.addEvent({
                                    id: dailyEventId,
                                    resourceId: item.EmployeeCode,
                                    title: `${employeeName} | ${siteName} | ${start.format('hh:mm A')} - ${endMoment.format('hh:mm A')}`,
                                    start: start.toISOString(),
                                    end: endMoment.toISOString(),
                                    backgroundColor: '#428bca',
                                    borderColor: '#428bca',
                                    textColor: 'white',
                                    display: 'block',
                                    extendedProps: {
                                        EmployeeName: employeeName,
                                        SiteName: siteName
                                    }
                                });
                            }
                        }
                    });
                }
            }

            current.add(1, 'day');
        }
    });

    calendar.render();
    hideSpinner();
}





function PopulatePlannedScheduleinCalendarOld() {
    showSpinner();

    const addedEventIds = new Set();
    const addedDatesGlobal = new Set(); // Prevent repeated weekends

    if (!Array.isArray(PlannedSchedule) || PlannedSchedule.length === 0) {
        console.warn("PlannedSchedule is empty or invalid.");
        hideSpinner();
        return;
    }

    PlannedSchedule.forEach(function (item) {
        const employeeName = item.EmployeeName ?? 'Unnamed';
        const siteName = item.SiteName ?? 'No Site';
        const eventId = item.RosterId;

        const startTime = isValidTime(item.StartTime) ? item.StartTime : '09:00';
        const endTime = isValidTime(item.EndTime) ? item.EndTime : '17:00';

        // Parse onDays safely
        let onDays = [];
        try {
            const rawOnDays = item.OnDays || item.onDays || '[]';
            onDays = Array.isArray(rawOnDays)
                ? rawOnDays.map(String)
                : JSON.parse(rawOnDays).map(String);
        } catch (e) {
            console.warn('Invalid OnDays:', item.OnDays || item.onDays, e);
        }

        // --- Handle Type 0 and Type 3 (Working Days) ---
        if (item.Type === 0 || item.Type === 3) {
            const startDate = moment(item.StartDate);
            const endDate = moment(item.EndDate);

            let current = moment(startDate);

            while (current.isSameOrBefore(endDate, 'day')) {
                const dayOfWeek = current.isoWeekday().toString(); // "1" = Monday ... "7" = Sunday

                if (onDays.includes(dayOfWeek)) {
                    const start = moment(`${current.format('YYYY-MM-DD')}T${startTime}`);
                    const endMoment = moment(`${current.format('YYYY-MM-DD')}T${endTime}`);

                    const formattedStart = start.isValid() ? start.format('hh:mm A') : '??';
                    const formattedEnd = endMoment.isValid() ? endMoment.format('hh:mm A') : '??';

                    const dailyEventId = `${eventId}-${current.format('YYYYMMDD')}`;
                    const title = `${employeeName} | ${siteName}\n| ${formattedStart} - ${formattedEnd}`;

                    if (!addedEventIds.has(dailyEventId)) {
                        addedEventIds.add(dailyEventId);
                        calendar.addEvent({
                            id: dailyEventId,
                            resourceId: item.EmployeeCode,
                            title,
                            start: start.format(),
                            end: endMoment.format(),
                            backgroundColor: item.Type === 3 ? '#428bca' : '#428bca',
                            borderColor: item.Type === 3 ? '#428bca' : '#428bca',
                            textColor: 'white',
                            display: 'block'
                        });
                    }
                }

                current.add(1, 'day');
            }
        }

        // --- Handle Weekends ---
        if (item.Type === 3) {
            try {
                const rawWeekendDays = item.WeekendDays || '[]';
                const weekendDays = Array.isArray(rawWeekendDays)
                    ? rawWeekendDays
                    : JSON.parse(rawWeekendDays);

                const weekendStartTime = isValidTime(item.WeekendStartTime) ? item.WeekendStartTime : startTime;
                const weekendEndTime = isValidTime(item.WeekendEndTime) ? item.WeekendEndTime : endTime;

                weekendDays.forEach(weekendDateStr => {
                    const date = moment(weekendDateStr);
                    const dateKey = date.format('YYYYMMDD');
                    const weekendId = `weekend-${eventId}-${dateKey}`;

                    if (addedDatesGlobal.has(dateKey) || addedEventIds.has(weekendId)) return;

                    const start = moment(`${date.format('YYYY-MM-DD')}T${weekendStartTime}`);
                    const endMoment = moment(`${date.format('YYYY-MM-DD')}T${weekendEndTime}`);
                    const formattedStart = start.isValid()
                        ? start.format('hh:mm A')
                        : '09:00 AM';

                    const formattedEnd = endMoment.isValid()
                        ? endMoment.format('hh:mm A')
                        : '05:00 PM';

                    const title = `${employeeName} | ${siteName} | Weekend | ${formattedStart} - ${formattedEnd}`;

                    calendar.addEvent({
                        id: weekendId,
                        resourceId: item.EmployeeCode,
                        title,
                        start: start.toISOString(),
                        end: endMoment.toISOString(),
                        backgroundColor: '#d9534f',
                        borderColor: '#d9534f',
                        textColor: 'white',
                        display: 'block'
                    });

                    addedEventIds.add(weekendId);
                    addedDatesGlobal.add(dateKey);
                });
            } catch (e) {
                console.error('❌ Invalid WeekendDays JSON:', item.WeekendDays, e);
            }
        }

        // ✅ --- Handle Additional Days ---
        if (item.IsAdditionalDay) {
            try {
                const rawAdditionalDays = item.AdditionalDays || '[]';
                const additionalDays = Array.isArray(rawAdditionalDays)
                    ? rawAdditionalDays
                    : JSON.parse(rawAdditionalDays);

                const additionalStartTime = isValidTime(item.AdditionalStartTime)
                    ? item.AdditionalStartTime
                    : startTime;

                const additionalEndTime = isValidTime(item.AdditionalEndTime)
                    ? item.AdditionalEndTime
                    : endTime;

                additionalDays.forEach(dateStr => {
                    const date = moment(dateStr);
                    if (!date.isValid()) return;

                    const dateKey = date.format('YYYYMMDD');
                    const additionalId = `additional-${item.EmployeeCode}-${dateKey}`; // 👈 FIXED HERE

                    if (addedEventIds.has(additionalId)) return;

                    const start = moment(`${date.format('YYYY-MM-DD')}T${additionalStartTime}`);
                    const endMoment = moment(`${date.format('YYYY-MM-DD')}T${additionalEndTime}`);

                    const formattedStart = start.format('hh:mm A');
                    const formattedEnd = endMoment.format('hh:mm A');

                    const title = `${employeeName} | ${siteName} | Extra Day | ${formattedStart} - ${formattedEnd}`;

                    calendar.addEvent({
                        id: additionalId,
                        resourceId: item.EmployeeCode,
                        title,
                        start: start.toISOString(),
                        end: endMoment.toISOString(),
                        backgroundColor: '#5cb85c',
                        borderColor: '#5cb85c',
                        textColor: 'white',
                        display: 'block'
                    });

                    addedEventIds.add(additionalId);
                });
            }
            catch (e) {
                console.error('❌ Invalid AdditionalDays JSON:', item.AdditionalDays, e);
            }
        }

    });

    calendar.render();
    hideSpinner();
}



function EnterFullScreen() {
    const appContent = document.getElementById('kt_app_content_container');
    appContent.classList.toggle('fullscreen');
    document.getElementById("exit-full-screen-row").removeAttribute("style");
    document.getElementById("filters-card-row").style.display = "none";
    document.getElementById("legend-row").style.display = "none";
}

function ExitFullScreen() {
    const appContent = document.getElementById('kt_app_content_container');
    appContent.classList.toggle('fullscreen');
    document.getElementById("exit-full-screen-row").style.display = "none";
    document.getElementById("filters-card-row").removeAttribute("style");
    document.getElementById("legend-row").removeAttribute("style");
}



function printFullCalendar() {
    var calendarDiv = document.getElementById("calendar");

    if (!calendarDiv) {
        alert("Calendar not found!");
        return;
    }

    // Clone the calendar div to avoid modifying the original
    var printContent = calendarDiv.cloneNode(true);

    // Remove buttons from the cloned calendar
    var buttons = printContent.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].parentNode.removeChild(buttons[i]);
    }

    // Open a new print window
    var printWindow = window.open("", "", "width=1000,height=700");

    // Copy all stylesheets and inline styles
    var styles = "";
    var styleSheets = document.styleSheets;

    for (var i = 0; i < styleSheets.length; i++) {
        try {
            if (styleSheets[i].href) {
                styles += '<link rel="stylesheet" href="' + styleSheets[i].href + '">';
            } else {
                var cssRules = styleSheets[i].cssRules || styleSheets[i].rules;
                if (cssRules) {
                    styles += "<style>";
                    for (var j = 0; j < cssRules.length; j++) {
                        styles += cssRules[j].cssText;
                    }
                    styles += "</style>";
                }
            }
        } catch (e) {
            console.warn("Could not load style:", styleSheets[i]);
        }
    }

    printWindow.document.write(`
    <html>
      <head>
        <title>Print Calendar</title>
        ${styles} <!-- Include all styles -->
        <style>
          @media print {
            body {
              font-family: Arial, sans-serif;
              padding: 10px;
            }
            .fc-header-toolbar {
              display: none; /* Hide toolbar (buttons like today, prev, next) */
            }
          }
        </style>
      </head>
      <body>
        ${printContent.outerHTML} <!-- Insert cleaned FullCalendar -->
      </body>
    </html>
  `);

    printWindow.document.close();
    printWindow.focus();
    setTimeout(function () {
        printWindow.print();
        printWindow.close();
    }, 1000); // Give time for styles to load
}


function _printCalendarCard() {
    var calendarCard = document.querySelector(".calendar-card");

    if (!calendarCard) {
        alert("Calendar card not found!");
        return;
    }

    // Clone the calendar card to avoid modifying the original
    var printContent = calendarCard.cloneNode(true);

    // Remove buttons from the cloned div
    var buttons = printContent.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].parentNode.removeChild(buttons[i]);
    }

    // Create a hidden print-only container
    var printContainer = document.createElement("div");
    printContainer.id = "printContainer";
    printContainer.appendChild(printContent);
    document.body.appendChild(printContainer);

    // Add print styles
    var style = document.createElement("style");
    style.innerHTML = `
    @media print {
      body * {
        visibility: hidden; /* Hide everything */
      }
      #printContainer, #printContainer * {
        visibility: visible; /* Show only the calendar card */
      }
      #printContainer {
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
      }
    }
  `;
    document.head.appendChild(style);

    // Print
    window.print();

    // Cleanup after printing
    document.head.removeChild(style);
    document.body.removeChild(printContainer);
}

function __printCalendarCard() {
    var calendarCard = document.querySelector(".calendar-card");

    if (!calendarCard) {
        alert("Calendar card not found!");
        return;
    }

    // Add print styles dynamically
    var style = document.createElement("style");
    style.innerHTML = `
    @media print {
        div:not(.calendar-card){
            display: none !important;
        }
      .calendar-card button {
        display: none !important; /* Hide buttons inside the calendar card */
      }
    }
  `;
    document.head.appendChild(style);

    // Trigger print (same as Ctrl + P)
    window.print();

    // Remove the print styles after printing
    document.head.removeChild(style);
}
function printCalendarCard() {
    var calendarCard = document.querySelector(".calendar-card");

    if (!calendarCard) {
        alert("Calendar card not found!");
        return;
    }

    // Add print styles dynamically
    var style = document.createElement("style");
    style.innerHTML = `
    @media print {
      @page {
        size: landscape; /* Force landscape mode */
      }

      /* Hide everything initially */
      body * {
        visibility: hidden;
      }

      /* Show only the calendar-card */
      .calendar-card, .calendar-card * {
        visibility: visible;
      }

      /* Move calendar-card to start from the second page */
      .calendar-card {
        position: relative;
        page-break-before: always; /* Push it to the second page */
        width: 100%;
      }

      /* Hide buttons inside the calendar-card */
      .calendar-card button {
        display: none !important;
      }

      /* Hide the first page content */
      body::before {
        content: "";
        display: block;
        height: 100vh; /* Creates a blank first page */
      }
    }
  `;
    document.head.appendChild(style);

    // Trigger print (same as Ctrl + P)
    window.print();

    // Remove the print styles after printing
    document.head.removeChild(style);
}
