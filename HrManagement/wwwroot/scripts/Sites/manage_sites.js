HRMSUtil.onDOMContentLoaded(function () {
    hideSpinner();

    RenderData();
});

var RenderData = function () {
    $("#tbl_managesites").DataTable({
        searching: false,
        ordering: true,
        paging: true,
        responsive: true,
        processing: true,
        pagingType: 'simple_numbers',
        "language": {
            "info": "Showing _START_ to _END_ of _TOTAL_ entries",
            "infoEmpty": "Showing 0 to 0 of 0 entries",
            "lengthMenu": "_MENU_ records",
            infoEmpty: 'No records to display',
            zeroRecords: 'No records to display',
        },
        "lengthMenu": [[10, 25, 50, 100], [10, 25, 50, 100]],
        responsive: {
            details: {
                type: 'column',
                defaultContent: '',
                target: 0
            },
        },
        columns: [
            {
                "class": "control",
                "orderable": false,
                "data": null,
                "defaultContent": ""
            },
            { title: 'Site Name', data: 'SiteName', className: 'all nowrap' },
            { title: 'Description', data: 'Description', className: 'all nowrap' },
            { title: 'Country', data: 'CountryName', className: 'all nowrap' },
            { title: 'Time Zone', data: 'TimeZoneName', className: 'all nowrap' },
            {
                title: 'Business Hours', data: 'BusinessHoursJson', className: 'all',
                render: function (data, type, row) {
                    if (!data) return '';

                    let tooltipHtml = '';
                    try {
                        const hours = JSON.parse(data);
                        hours.sort((a, b) => (a.dayNumber ?? 0) - (b.dayNumber ?? 0));

                        hours.forEach(day => {
                            tooltipHtml += `<strong>${day.day}</strong><br>`;

                            if (day.open && Array.isArray(day.ranges) && day.ranges.length > 0) {
                                day.ranges.forEach(r => {
                                    if (r.start && r.end) {
                                        tooltipHtml += `${toAmPm(r.start)} – ${toAmPm(r.end)}<br>`;
                                    }
                                });
                            } else if (day.open) {
                                tooltipHtml += `Open<br>`;
                            } else {
                                tooltipHtml += `Closed<br>`;
                            }

                            tooltipHtml += `<br>`;
                        });
                    } catch (e) {
                        console.error('Invalid BusinessHoursJson', e);
                        tooltipHtml = data;
                    }
                    return `
            <span class="badge p-4 bg-primary text-white"
                data-bs-toggle="tooltip"
                data-bs-html="true"
                data-bs-title="${tooltipHtml.replace(/"/g, '&quot;')}">
                View Hours
            </span>
        `;
                }
            },
            {
                title: 'Is Delete Requested',
                data: 'IsActive',
                className: 'all nowrap',
                render: function (data, type, row) {
                    return data == true ? "No" : "Yes";
                }
            },

            {
                title: 'Action',
                data: null,
                className: 'all nowrap',
                render: function (data, type, row) {
                    var btns = '';
                    btns += '<a type="button" href="' + sitePath + 'Home/AddSite?Id=' + row["Id"] + '" class="btn btn-sm btn-primary btn-icon me-1" title="Edit Site"><i class="fa fa-pencil-square"></i></a>';

                    if (row["IsActive"] && UserRoleName.toLowerCase().indexOf('admin') > -1) {
                        btns += '<span type="button" class="btn btn-sm btn-danger btn-icon me-1 btndelete" data-id="' + row["Id"] + '" title="Delete Site"><i class="fa fa-trash"></i></span>';
                    }

                    if (UserRoleName.toLowerCase().indexOf('super admin') > -1 &&
                        (row["IsActive"] == false || row["IsActive"] == 'false') &&
                        (row["IsActiveApproved"] == false || row["IsActiveApproved"] == 'false' || row["IsActiveApproved"] == null || row["IsActiveApproved"] == ''))
                    {
                        btns += '<span type="button" class="btn btn-sm btn-warning btn-icon me-1 btnapprovedelete" data-id="' + row["Id"] + '" title="Approve Site Deletion"><i class="fa fa-trash"></i></span>';
                    }

                    return btns;
                }
            }
        ],
        columnDefs: [
            {
                className: "dtr-control",
                orderable: false,
                targets: 0
            }
        ],
        "iDisplayLength": 10,
        "bSortClasses": false,
        "bPaginate": true,
        "bAutoWidth": false,
        "autoWidth": false,
        "filter": false,
        "bDestroy": true,
        "bDeferRender": true,
        "bServerSide": true,
        "sAjaxSource": sitePath + "api/SitesAPI/GetSites",
        "fnServerParams": function (aoData) {
        },
        "fnPreDrawCallback": function () {
            return true;
        },
        "fnServerData": function (sSource, aoData, fnCallback) {
            blockTable();
            var queryData = getSitesFilters();
            aoData.forEach(function (item) {
                queryData[item.name] = item.value;
            });
            queryData.SortCol = queryData["mDataProp_" + queryData.iSortCol_0];

            Ajax.post(sSource, queryData, function (data) {
                if (data != null && data != "") {
                    console.log(data);
                    fnCallback(data);
                } else {
                    fnCallback();
                }
            });
        },
        "fnDrawCallback": function () {
            unblockTable();
            hideOverlay();
            const tooltipTriggerList = document.querySelectorAll('[data-bs-toggle="tooltip"]');
            tooltipTriggerList.forEach(el => new bootstrap.Tooltip(el));
        },
        "dom":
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


function getSitesFilters() {
    var filter = {};
    filter.siteName = $("#site-name").val();
    filter.countryId = $("#site-country").val();
    filter.timeZoneId = $("#site-timezone").val();

    return filter;
}


function toAmPm(time24) {
    if (!time24) return '';
    let [hour, minute] = time24.split(':').map(Number);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12 || 12; // convert 0 -> 12
    return `${hour}:${minute.toString().padStart(2, '0')} ${ampm}`;
}

$(document).on("click", ".btndelete", function () {

    var $self = $(this);
    var siteId = $self.data("id");

    Swal.fire({
        text: "Are you sure you want to delete this Site?",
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

            Ajax.post(sitePath + "api/SitesAPI/DeleteSiteById?Id=" + siteId, null, function (resp) {
                if (resp.StatusCode == 200) {

                    Swal.fire({
                        text: "Site deleted successfully.",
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
                            window.location.href = "/Home/ManageSites";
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

$(document).on("click", ".btnapprovedelete", function () {

    var $self = $(this);
    var siteId = $self.data("id");

    Swal.fire({
        text: "Are you sure you want to approve deletion of this Site?",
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

            Ajax.post(sitePath + "api/SitesAPI/ApproveDeleteSiteById?Id=" + siteId, null, function (resp) {
                if (resp.StatusCode == 200) {

                    Swal.fire({
                        text: "Site deletion approved successfully.",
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
                            window.location.href = "/Home/ManageSites";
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
    filterSites();
});
$('#btnClear').click(function () {
    cancelSearch();
});

function filterSites() {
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

    var element = document.querySelector("#tbl_managesites")
    var blockUI = KTBlockUI.getInstance(element);

    if (blockUI.blocked) {
        setTimeout(() => {
            blockUI.release();
            blockUI.destroy();
        }, 1000);
    }
}

function blockTable() {

    var element = document.querySelector("#tbl_managesites")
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



    var element = document.querySelector("#tbl_managesites")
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