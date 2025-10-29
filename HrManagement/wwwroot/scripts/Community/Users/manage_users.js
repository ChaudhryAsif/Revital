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

            {
                title: 'Profile',
                data: 'ProfilePhotoUrl',
                className: 'all nowrap text-center',
                orderable: false,
                render: function (data, type, row) {
                    var imageUrl = data && data !== "null"
                        ? data
                        : '/profile-photos/img_1740304073560.png?u=' + encodeURIComponent(row.Email || row.FirstName || row.Id);
                    return '<img src="' + imageUrl + '" class="rounded-circle" style="height:40px;width:40px;" />';
                }
            },

            { title: 'First Name', data: 'FirstName', className: 'all nowrap' },
            { title: 'Last Name', data: 'LastName', className: 'all nowrap' },
            { title: 'Email', data: 'Email', className: 'all nowrap' },
            { title: 'Employee Status', data: 'EmploymentStatus', className: 'all nowrap' },
            { title: 'Position Name', data: 'PositionName', className: 'all nowrap' },
           
            {
                title: 'Action',
                data: null,
                className: 'all nowrap',
                render: function (data, type, row) {
                    var btns = '';
                    if (UserRoleName.toLowerCase().indexOf('admin') > -1 || UserRoleName.toLowerCase().indexOf('super admin') > -1) {
                        if (!row["IsBlocked"]) {
                            btns += '<span type="button" class="btn btn-sm btn-danger btn-icon me-1 btn-block" onclick="blockUsers(\'' + row["Id"] + '\', 1)" data-id="' + row["Id"] + '" title="Block User"><i class="bi bi-person-slash"></i></span>';
                        } else {
                            btns += '<span type="button" class="btn btn-sm btn-success btn-icon me-1 btn-unblock" onclick="blockUsers(\'' + row["Id"] + '\', 0)" data-id="' + row["Id"] + '" title="Unblock User"><i class="bi bi-person-check"></i></span>';
                        }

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
        "sAjaxSource": sitePath + "api/CommunityAPI/GetEmployeesList",
        "fnServerParams": function (aoData) {
            // Add extra params if needed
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
            queryData.pageSize = parseInt(queryData.iDisplayLength) || 10;
            queryData.pageNumber = Math.floor((parseInt(queryData.iDisplayStart) || 0) / queryData.pageSize);
            queryData.offset = queryData.pageNumber * queryData.pageSize;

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
    filter.firstName = $("#site-name").val();
    filter.lastName = $("#site-country").val();
    return filter;
}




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


function blockUsers(id, blockUsers) {


    console.log(id);
    console.log(blockUsers);

    var message = blockUsers==1 ? "Are you sure you want to block Users" : "Are you sure you want to Unblock Users?";
    Swal.fire({
        text: message,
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

            

            var url = blockUsers == 1 ? sitePath + "api/CommunityAPI/Delete?id=" + id + "&blockUsers=" + true : sitePath + "api/CommunityAPI/Delete?id=" + id + "&blockUsers=" + false;
            Ajax.get(url, function (resp) {
                if (resp.StatusCode == 200) {
                    Swal.fire({
                        text: "User Status changes successfully!",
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
                    }).then(function () {
                        location.reload();
                    });
                } else {
                    showErrorModal("Error occurred. Please contact your system administrator.");
                }
            });

        } else if (result.dismiss === Swal.DismissReason.cancel) {
        }
    });
}