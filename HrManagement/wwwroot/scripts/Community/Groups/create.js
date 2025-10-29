var groupConstraints = {
    "groupName": {
        presence: {
            message: " is required."
        }
    },
    "groupDescription": {
        presence: {
            message: " is required."
        }
    }
};
function showAddGroupModal() {

    $('#trainingModalLabel').html('<strong>Create Group</strong>');
    $('#addGroupbtn').text('Create');
    $('#addGroupForm')[0].reset();
    $('#visible-to').val('').trigger('change');
    $('#department-sub-category-dd').addClass('d-none')
    const modal = new bootstrap.Modal(document.getElementById('addGroupModal'));
    modal.show();
    registerEventListners.init();
    PopulateDropDowns();

}
function PopulateDropDowns() {
    var ddDepartments = document.querySelector('#departments');
    $(ddDepartments).empty();
    var lstDepartments = (DropDownsData.Departments || []);
    var option = new Option();
    ddDepartments.appendChild(option);
    //var option = new Option("All", -1, false, false);
    //ddDepartments.appendChild(option);
    lstDepartments.forEach(function (item) {

        var option = new Option(item.DepartmentName, item.DepartmentId, false, false);
        ddDepartments.appendChild(option);
    });


    var ddSites = document.querySelector('#sites');
    $(ddSites).empty();
    var lstSites = (DropDownsData.Sites || []);
    var option = new Option();
    ddSites.appendChild(option);
    //var option = new Option("All", -1, false, false);
    //ddSites.appendChild(option);
    lstSites.forEach(function (item) {

        var option = new Option(item.SiteName, item.Id, false, false);
        ddSites.appendChild(option);
    });


    var ddEmployees = document.querySelector('#employees');
    $(ddEmployees).empty();
    var lstEmployees = (DropDownsData.Employees || []);
    var option = new Option();
    ddEmployees.appendChild(option);
    //var option = new Option("All", -1, false, false);
    //ddEmployees.appendChild(option);
    lstEmployees.forEach(function (item) {

        var option = new Option(item.FirstName + " " + item.LastName, item.EmployeeCode, false, false);
        ddEmployees.appendChild(option);
    });


    var ddDepartmentSubCategory = document.querySelector('#department-sub-category');
    $(ddDepartmentSubCategory).empty();

    var lstDepartmentSubCategories = (DropDownsData.DepartmentSubCategories || []);
    var option = new Option(); // You may want to add a label like "--Select--"
    ddDepartmentSubCategory.appendChild(option);

    lstDepartmentSubCategories.forEach(function (item) {
        var option = new Option(item.SubCategoryName, item.Id, false, false);
        ddDepartmentSubCategory.appendChild(option);
    });

    //if (cb) {
    //    cb();
    //}
}
$(document).on('change', '#departments', function () {
    var selectedDepartments = $("#departments").val(); // This is an array if multiple selected

    if (selectedDepartments && selectedDepartments.length > 0) {
        var deptCategories = DropDownsData?.DepartmentSubCategories?.filter(function (item) {
            return selectedDepartments.includes(item.DepartmentId.toString()); // convert if needed
        });

        var ddDepartmentSubCategory = document.querySelector('#department-sub-category');
        $(ddDepartmentSubCategory).empty();

        var lstDepartmentSubCategories = (deptCategories || []);
        var option = new Option(); // You may want to add a label like "--Select--"
        ddDepartmentSubCategory.appendChild(option);

        lstDepartmentSubCategories.forEach(function (item) {
            var option = new Option(item.SubCategoryName, item.Id, false, false);
            ddDepartmentSubCategory.appendChild(option);
        });
    }
});


var registerEventListners = function () {

    return {
        init: function () {

            $(document).on('change', '#visible-to', function () {
                var $self = $(this);
                var selectedOption = $(this).val();

                if (selectedOption == "departments") {
                    $("#departments-dd").removeClass('d-none');
                    $("#department-sub-category-dd").removeClass('d-none');
                    $("#department-sub-category").select2();
                    $("#employees-dd").addClass('d-none');
                    $("#sites-dd").addClass('d-none');

                    groupConstraints.departments = { presence: { message: "is required.", allowEmpty: false } };

                }
                else if (selectedOption == "sites") {
                    $("#sites-dd").removeClass('d-none');
                    $("#departments-dd").addClass('d-none');
                    $("#department-sub-category-dd").addClass('d-none');
                    $("#employees-dd").addClass('d-none');

                    groupConstraints.sites = { presence: { message: "is required.", allowEmpty: false } };
                }
                else if (selectedOption == "employees") {
                    $("#employees-dd").removeClass('d-none');
                    $("#sites-dd").addClass('d-none');
                    $("#departments-dd").addClass('d-none');
                    $("#department-sub-category-dd").addClass('d-none');

                    groupConstraints.employees = { presence: { message: "is required.", allowEmpty: false } };
                }
                else {

                    delete groupConstraints.departments;
                    delete groupConstraints.sites;
                    delete groupConstraints.employees;

                    $("#sites-dd").addClass('d-none');
                    $("#departments-dd").addClass('d-none');
                    $("#employees-dd").addClass('d-none');
                }
            })
        }
    };

}();

$("#addGroupbtn").on("click", function () {
    var form = document.querySelector("#addGroupForm");
    var errors = validate(form, groupConstraints);
    showErrors(form, errors || {});
    if (!errors) {
        var formData = new FormData();
        let message = ($("#groupId").val() && $("#groupId").val() !== "0")
            ? "Group Updated successfully"
            : "Group Created successfully";
        formData.append("groupId", $("#groupId").val());
        formData.append("fileId", $("#fileId").val());
        formData.append("groupName", $("#groupName").val());
        formData.append("groupDescription", $("#groupDescription").val());
        formData.append("visibleTo", $("#visible-to").val());
        formData.append("departments", ($("#departments").val() || []).length > 0 ? JSON.stringify($("#departments").val()) : null);
        formData.append("departmentsSubCategories", ($("#department-sub-category").val() || []).length > 0 ? JSON.stringify($("#department-sub-category").val()) : null);
        formData.append("employees", ($("#employees").val() || []).length > 0 ? JSON.stringify($("#employees").val()) : null);
        formData.append("sites", ($("#sites").val() || []).length > 0 ? JSON.stringify($("#sites").val()) : null);
        // append file
        if ($("#avatarUrl")[0].files.length > 0) {
            formData.append("images", $("#avatarUrl")[0].files[0]);
        }

        const token = localStorage.getItem('jwtToken');

        $.ajax({
            url: sitePath + "api/GroupsAPI/Add",
            type: "POST",
            data: formData,
            processData: false,
            contentType: false,
            headers: {
                'Authorization': `Bearer ${token}`
            },
            beforeSend: function () {
                Ajax.enqueueSpinner();
            },
            success: function (response) {
                if (response.StatusCode == 200) {
                    Swal.fire({
                        text: message,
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
                        window.location.href = "/Community/Groups";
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
            },
            error: function (err) {
                console.log("Error", err);
            },
            complete: function () {
                Ajax.dequeueSpinner();
            }
        });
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