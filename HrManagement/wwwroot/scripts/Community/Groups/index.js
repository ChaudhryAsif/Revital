HRMSUtil.onDOMContentLoaded(function () {

    loadData()

    unspin();
});
function loadData() {

    const url = sitePath + "api/GroupsAPI/GetAll";
    const token = localStorage.getItem('jwtToken');
    $('#groupsTable').DataTable({
        processing: true,
        serverSide: true,
        destroy: true,
        ajax: function (data, callback) {
            const params = {
                search: data.search?.value ?? '',
                sortColumn: data.columns[data.order[0].column].data || 'CreatedDate',
                sortDirection: data.order[0].dir || 'DESC',
                pageNumber: Math.floor(data.start / data.length),
                pageSize: data.length
            };

            $.ajax({
                url: url,
                method: "GET",
                data: params,
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                success: function (res) {

                    console.log(res);

                    const totalCount = res.data?.[0]?.totalCount || 0;

                    callback({
                        data: res.data,
                        recordsTotal: totalCount,
                        recordsFiltered: totalCount
                    });
                },
                error: function (xhr) {
                    console.error("API error:", xhr.responseText);
                }
            });
        },
        columns: [
            {
                data: null,
                render: function (row) {
                    return `
                <img src="${row.FilePath}" class="rounded-circle shadow-sm me-2" alt="Group" width="40" height="40">
                <span class="fw-semibold">${row.GroupName}</span>
              `;
                }
            },
            { data: 'GroupDescription' },
            {
                data: 'CreatedDate',
                render: function (date) {
                    return new Date(date).toISOString().split('T')[0];
                }
            },
            {
                data: null,
                render: function (row) {
                    let html = `
        <button class="btn btn-sm btn-primary" onclick="showUpdateGroupModal(${row.GroupId})" title="Edit Group">
            <i class="bi bi-pencil"></i>
        </button>
    `;

                    if (UserRoleName.toLowerCase().includes('super admin') && row.IsActive === false && row.IsApproved === false) {
                                        html += `
                            <button class="btn btn-sm btn-warning" onclick="deleteGroup(${row.GroupId}, true)" title="Delete">
                                <i class="bi bi-trash-fill"></i>
                            </button>
                        `;
                                    } else {
                                        html += `
                            <button class="btn btn-sm btn-danger" onclick="deleteGroup(${row.GroupId}, false)" title="Delete">
                                <i class="bi bi-trash"></i>
                            </button>
                        `;
                                    }

                                    return html;
                }

            }
        ]
    });
}
function getGroupById(id) {
    var url = sitePath + "/api/GroupsAPI/GetById/" + id;
    Ajax.get(url, function (resp) {
        if (resp.statusCode === 200) {
            console.log("Group details:", resp.data);
            $('#groupId').val(resp.data.groupId);
            $('#groupName').val(resp.data.groupName);
            $('#groupDescription').val(resp.data.groupDescription);
            $('#avatarUrl').val(resp.data.avatarUrl);
            $('#visibleTo').val(resp.data.visibleTo);
            $('#departments').val(resp.data.departments);
            $('#employees').val(resp.data.employees);
            $('#sites').val(resp.data.sites);

        } else {
            alert(resp.message);
        }
    });
}

function deleteGroup(id, hard) {
    var message = hard ? "Are you sure you want to Delete Permanently" : "Are you sure you want to Delete Group?";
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
            var url = sitePath + "api/GroupsAPI/Delete?id=" + id + "&hard=" + hard;
            Ajax.get(url, function (resp) {
                if (resp.StatusCode == 200) {
                    Swal.fire({
                        text: "Group Deleted successfully!",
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