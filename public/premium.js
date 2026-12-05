
'use strict';

document.addEventListener('DOMContentLoaded', () => {

  const paymentStatus = document.getElementById('paymentStatus');
  const nameInput = document.getElementById('customerName');
  const emailInput = document.getElementById('customerEmail');
  const packageButtons = document.querySelectorAll('[data-package]');

const API = 'https://smart-document-hub-w9j5.onrender.com/api';

  const packageDetails = {
    basic: { name: 'Basic', amount: 19900 },
    standard: { name: 'Standard', amount: 49900 },
    premium: { name: 'Premium', amount: 99900 }
  };

  let checkoutInProgress = false;

  // Display payment messages
  function showStatus(message, type = 'info') {
    if (!paymentStatus) {
      alert(message);
      return;
    }

    paymentStatus.textContent = message;
    paymentStatus.className = `show ${type}`;
  }

  // Enable package buttons
  function enablePackageButtons() {
    packageButtons.forEach(button => {
      button.disabled = false;
    });

    checkoutInProgress = false;
  }

  // Send requests to backend
  async function postJSON(endpoint, body) {

    const response = await fetch(`${API}${endpoint}`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error || `Server error (${response.status}).`
      );
    }

    return data;
  }

  // Start Razorpay checkout
  async function beginCheckout(packageKey) {

    if (checkoutInProgress) return;

    const selected = packageDetails[packageKey];

    if (!selected) {
      showStatus('Please choose a valid package.', 'error');
      return;
    }

    // Get customer details
    const name = nameInput?.value.trim() || '';
    const email = emailInput?.value.trim() || '';

    // Validate email
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!name || !validEmail) {

      showStatus(
        'Please enter your full name and a valid email address.',
        'error'
      );

      document.getElementById('customerForm')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });

      if (!name) {
        nameInput?.focus();
      } else {
        emailInput?.focus();
      }

      return;
    }

    // Check Razorpay SDK
    if (typeof window.Razorpay !== 'function') {

      showStatus(
        'Razorpay Checkout did not load. Check your internet connection and reload the page.',
        'error'
      );

      return;
    }

    checkoutInProgress = true;

    packageButtons.forEach(button => {
      button.disabled = true;
    });

    showStatus(`Preparing ${selected.name} checkout...`);

    try {
  // Create payment order on the backend
  const order = await postJSON('/create-order', {
    packageKey: packageKey,
    customerName: name,
    customerEmail: email
  });
      // Validate order details
      if (
        !order.keyId ||
        !order.orderId ||
        !Number.isFinite(Number(order.amount)) ||
        Number(order.amount) <= 0
      ) {
        throw new Error(
          'The server returned incomplete payment-order details.'
        );
      }

      let paymentHandled = false;

      // Razorpay configuration
      const checkout = new window.Razorpay({

        key: order.keyId,

        amount: Number(order.amount),

        currency: order.currency || 'INR',

        name: 'Smart Document',

        description: `${selected.name} package`,

        order_id: order.orderId,

        prefill: {
          name: name,
          email: email
        },

        theme: {
          color: '#234f9b'
        },

        // Handle checkout closing
        modal: {
          ondismiss: function () {

            console.log('Razorpay checkout was dismissed');

            if (!paymentHandled) {

              showStatus(
                'Checkout was closed. If you completed payment, check your payment status before trying again.',
                'info'
              );

            }

            enablePackageButtons();
          }
        },

        // Handle successful payment
        handler: async function (result) {

          paymentHandled = true;

          showStatus('Payment received. Verifying payment...');

          try {

            const verification = await postJSON('/verify-payment', {
              ...result,
              packageKey
            });

            if (!verification.verified) {
              throw new Error(
                verification.error ||
                'The server could not verify this payment.'
              );
            }

            showStatus(
              `Payment verified for ${selected.name}. Payment ID: ${result.razorpay_payment_id}`,
              'success'
            );

          } catch (error) {

            console.error('Payment verification error:', error);

            showStatus(
              `Payment verification needs attention: ${error.message}. Keep your payment ID if one was provided.`,
              'error'
            );

          } finally {

            enablePackageButtons();

          }
        }

      });

      // Handle failed payment
      checkout.on('payment.failed', function (event) {

        console.error('Razorpay payment failed:', event.error);

        showStatus(
          event?.error?.description ||
          event?.error?.reason ||
          'Razorpay payment failed. Please try again.',
          'error'
        );

        enablePackageButtons();

      });

      // Handle checkout errors
      checkout.on('payment.error', function (event) {

        console.error('Razorpay checkout error:', event);

        showStatus(
          'A Razorpay checkout error occurred. Please check the Console.',
          'error'
        );

      });

      // Open Razorpay checkout
      console.log('Opening Razorpay checkout now');

      console.log('Page URL:', window.location.href);

      console.log('Razorpay object:', checkout);

      console.log('Order ID:', order.orderId);

      checkout.open();

      console.log('Razorpay open() called');

    } catch (error) {

      console.error('Checkout error:', error);

      showStatus(
        `${error.message} Make sure your backend is running on port 3000.`,
        'error'
      );

      enablePackageButtons();

    }

  }

  // Package button click events
  packageButtons.forEach(button => {

    button.addEventListener('click', event => {

      event.preventDefault();

      if (button.disabled || checkoutInProgress) return;

      document.querySelectorAll('.card').forEach(card => {
        card.classList.remove('selected');
      });

      button.closest('.card')?.classList.add('selected');

      beginCheckout(button.dataset.package);

    });

  });

});
