var SiteId = getParameterByName("Id") || null;
var SiteData = null;

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hoursData = {};
HRMSUtil.onDOMContentLoaded(function () {

    if (SiteId) {
        loadData()
    }

    unspin();



    // Render day rows
    days.forEach(day => {
        hoursData[day] = { open: false, ranges: [] };
        $('#daysContainer').append(`
      <div class="day-row row align-items-center" data-day="${day}">
        <div class="col-3 day-label">${day}</div>
        <div class="col-2 form-check form-switch">
          <input class="form-check-input open-toggle" type="checkbox">
          <label class="form-check-label">Open</label>
        </div>
        <div class="col time-col"></div>
        <div class="col-auto">
          <button type="button" class="btn btn-sm btn-primary add-range" disabled>Add Slot</button>
        </div>
      </div>
    `);
    });
});
function loadData() {
    var url = sitePath + "api/SitesAPI/GetSiteById?Id=" + SiteId;
    Ajax.get(url, function (resp) {
        if (resp.StatusCode === 200) {
            const site = resp.Site;
            SiteData = site;
            // Basic fields
            $("#site-name").val(site.SiteName);
            $("#site-country").val(site.CountryId).trigger("change");
            $("#site-timezone").val(site.TimeZoneId).trigger("change");
            $("#Description").val(site.Description);

            if (site.BusinessHoursJson) {
                try {
                    const hours = JSON.parse(site.BusinessHoursJson);

                    hours.forEach(dayObj => {
                        const dayName = dayObj.day;
                        const $row = $(`.day-row[data-day="${dayName}"]`);
                        if ($row.length === 0) return;

                        // ✅ Keep all slots from API
                        hoursData[dayName] = {
                            open: dayObj.open,
                            ranges: dayObj.ranges.map(r => ({
                                start: r.start,
                                end: r.end
                            }))
                        };

                        // Set toggle state without overwriting ranges
                        $row.find(".open-toggle").prop("checked", dayObj.open);

                        // Enable/disable add button
                        $row.find(".add-range").prop("disabled", !dayObj.open);

                        // Render all slots from API
                        renderRanges($row, dayName);
                    });
                } catch (e) {
                    console.error("Invalid BusinessHoursJson", e);
                }
            }


        }
    });
}


// These are the constraints used to validate the form
var constraints = {
    "site-name": {
        // Site Name is required
        presence: {
            message: " is required."
        }
    },
    "site-country": {
        // Site Country is required
        presence: {
            message: " is required."
        }
    },
    "site-timezone": {
        // Site Time Zone is required
        presence: { message: " is required." }
    },

};

$("#add-update-site").on("click", function () {
    var form = document.querySelector("#add-update-site-form");
    var errors = validate(form, constraints);
    showErrors(form, errors || {});
    if (!errors) {
        var site = {};
        site.siteName = $("#site-name").val();
        site.countryId = $("#site-country").val();
        site.countryName = $("#site-country :Selected").text();
        site.timeZoneId = $("#site-timezone").val();
        site.description = $("#Description").val();
        site.timeZoneName = $("#site-timezone :Selected").text();
        site.timeZoneOffset = $("#site-timezone :Selected").data("offset");

        if (SiteId != null) {
            site.Id = SiteData.Id;
            site.CreatedBy = SiteData.CreatedBy;
            site.CreatedById = SiteData.CreatedById;
            site.CreatedDate = SiteData.CreatedDate;
        }
        // Map day names to numbers
        const dayNumbers = {
            Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4,
            Friday: 5, Saturday: 6, Sunday: 7
        };

        let businessHours = [];
        let validationFailed = false;

        $(".day-row").each(function () {
            const dayName = $(this).data("day");
            const isOpen = $(this).find(".open-toggle").is(":checked");

            const dayObj = {
                day: dayName,
                dayNumber: dayNumbers[dayName],
                open: isOpen
            };

            if (!isOpen) {
                dayObj.ranges = [];
            } else {
                let ranges = [];

                // Validate each slot
                $(this).find(".time-range").each(function (i) {
                    const startTime = $(this).find(".start-time").val();
                    const endTime = $(this).find(".end-time").val();
                    const slot = i + 1;

                    if (!startTime || !endTime) {
                        Swal.fire({ text: `${dayName} slot ${slot}: Please enter both start and end time.`, icon: "warning", });
                        validationFailed = true;
                        return false; // break inner loop
                    }

                    const start = moment(startTime, "HH:mm");
                    const end = moment(endTime, "HH:mm");

                    if (!start.isValid() || !end.isValid() || !start.isBefore(end)) {
                        Swal.fire({ text: `${dayName} slot ${slot}: Start time must be before end time.`, icon: "warning", });
                        validationFailed = true;
                        return false;
                    }

                    ranges.push({ start: startTime, end: endTime, slot });
                });

                if (validationFailed) return false; // break outer loop

                // Check for overlaps
                for (let a = 0; a < ranges.length; a++) {
                    for (let b = a + 1; b < ranges.length; b++) {
                        const startA = moment(ranges[a].start, "HH:mm");
                        const endA = moment(ranges[a].end, "HH:mm");
                        const startB = moment(ranges[b].start, "HH:mm");
                        const endB = moment(ranges[b].end, "HH:mm");

                        if (startA.isBefore(endB) && startB.isBefore(endA)) {
                            Swal.fire({
                                text: `${dayName}: Slot ${ranges[a].slot} overlaps with Slot ${ranges[b].slot}.`,
                                icon: "warning",
                            });
                            validationFailed = true;
                            break;
                        }
                    }
                    if (validationFailed) break;
                }

                if (validationFailed) return false;

                dayObj.ranges = ranges;
            }

            businessHours.push(dayObj);
        });

        if (validationFailed) return; // stop before posting

        site.businessHoursJson = JSON.stringify(businessHours);

        site.businessHoursJson = JSON.stringify(businessHours);


        console.log(site); // You’ll now see businessHours in the payload

        var url = sitePath + 'api/SitesAPI/UpsertSite';

        Ajax.post(url, site, function (response) { // Ensure you use the correct data (exportRequestBody)
            //hideSpinner();

            if (response.StatusCode == 200) {
                Swal.fire({
                    text: "Site added successfully.",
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
                    window.location.href = "/Home/ManageSites";
                    if (result.isConfirmed) { }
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

        //showSuccess();
    }
    else {
        Swal.fire({
            text: "Please complete mandatory fields.",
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



$('#daysContainer').on('change', '.open-toggle', function () {
    const row = $(this).closest('.day-row');
    const day = row.data('day');
    const isOpen = $(this).is(':checked');

    hoursData[day].open = isOpen;

    if (!isOpen) {
        hoursData[day].ranges = [];
    } else if (hoursData[day].ranges.length === 0) {
        // Only add default if no slots exist
        hoursData[day].ranges = [{ start: '09:00', end: '17:00' }];
    }

    row.find('.add-range').prop('disabled', !isOpen);
    renderRanges(row, day);
});


// Add range
$('#daysContainer').on('click', '.add-range', function () {
    const row = $(this).closest('.day-row');
    const day = row.data('day');
    hoursData[day].ranges.push({ start: '09:00', end: '17:00' });
    renderRanges(row, day);

});

// Change time
$('#daysContainer').on('change', '.time-input', function () {
    const row = $(this).closest('.day-row');
    const day = row.data('day');
    const idx = $(this).data('idx');
    const field = $(this).data('field');
    hoursData[day].ranges[idx][field] = $(this).val();

});

// Remove range
$('#daysContainer').on('click', '.remove-range', function () {
    const row = $(this).closest('.day-row');
    const day = row.data('day');
    const idx = $(this).data('idx');
    hoursData[day].ranges.splice(idx, 1);
    renderRanges(row, day);

});



function renderRanges(row, day) {
    const col = row.find('.time-col');
    col.empty();
    hoursData[day].ranges.forEach((r, idx) => {
        col.append(`
        <div class="time-range mb-1">
          <input type="time" class="form-control form-control-sm time-input start-time" data-idx="${idx}" data-field="start" value="${r.start}">
          <span>to</span>
          <input type="time" class="form-control form-control-sm time-input end-time" data-idx="${idx}" data-field="end" value="${r.end}">
          <button type="button" class="btn btn-sm btn-danger remove-range" data-idx="${idx}">&times;</button>
        </div>
      `);
    });
}