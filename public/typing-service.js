
'use strict';

document.addEventListener('DOMContentLoaded', function () {

    const form = document.getElementById('typingForm');
    const serviceType = document.getElementById('serviceType');
    const fileInput = document.getElementById('documentFile');
    const status = document.getElementById('typingStatus');

    // SERVICE CARDS
    const cards = document.querySelectorAll('.info-card');

    cards.forEach(function (card) {

        const button = card.querySelector('.cta-button');
        if (!button) return;

        button.addEventListener('click', function (event) {

            event.preventDefault();

            const title = card.querySelector('h2');
            if (!title) return;

            const serviceName = title.textContent.trim();

            if (serviceName === 'Document Typing') {
                serviceType.value = 'Document typing';
            } else if (serviceName === 'PDF / Image to Word') {
                serviceType.value = 'PDF / image to Word';
            } else if (serviceName === 'Formatting & Cleanup') {
                serviceType.value = 'Formatting and cleanup';
            }

            form.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });

        });

    });

    // FILE SELECTION
    if (fileInput) {

        fileInput.addEventListener('change', function () {

            if (fileInput.files.length === 0) return;

            const file = fileInput.files[0];

            showMessage('Selected file: ' + file.name, false);

        });

    }

    // FORM SUBMISSION
    if (form) {

        form.addEventListener('submit', async function (event) {

            event.preventDefault();

            const name = document.getElementById('customerName').value.trim();
            const email = document.getElementById('customerEmail').value.trim();
            const service = serviceType.value.trim();
            const pageCount = document.getElementById('pageCount')?.value || '';
            const deadline = document.getElementById('deadline')?.value || '';
            const details = document.getElementById('details').value.trim();

            if (!name || !email || !service || !details) {
                showMessage('Please fill in all required fields.', true);
                return;
            }

            // Prepare form data, including optional attachment
            const formData = new FormData();

            formData.append('customerName', name);
            formData.append('customerEmail', email);
            formData.append('serviceType', service);
            formData.append('pageCount', pageCount);
            formData.append('deadline', deadline);
            formData.append('details', details);

            if (fileInput && fileInput.files.length > 0) {
                formData.append('documentFile', fileInput.files[0]);
            }

            const submitButton = form.querySelector('[type="submit"]');

            if (submitButton) {
                submitButton.disabled = true;
                submitButton.textContent = 'Submitting...';
            }

            showMessage('Submitting your request. Please wait...', false);

            try {

const response = await fetch('https://smart-document-hub-w9j5.onrender.com/api/typing-request', {
                        method: 'POST',
                    body: formData,
                    credentials: 'include'
                });

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(result.message || 'Unable to submit your request.');
                }

                showMessage(
                    'Your request was submitted successfully! Request ID: ' + result.requestId,
                    false
                );

                form.reset();

            } catch (error) {

                console.error('Typing request error:', error);

                showMessage(
                    error.message || 'Unable to submit your request. Please try again.',
                    true
                );

            } finally {

                if (submitButton) {
                    submitButton.disabled = false;
                    submitButton.textContent = 'Prepare My Request Summary →';
                }

            }

        });

    }

    // MESSAGE
    function showMessage(message, isError) {

        if (!status) return;

        status.textContent = message;

        if (isError) {
            status.classList.add('error');
            status.classList.remove('success');
        } else {
            status.classList.add('success');
            status.classList.remove('error');
        }

    }

});
