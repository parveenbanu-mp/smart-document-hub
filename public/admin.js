
'use strict';

const API_URL = 'https://smart-document-hub-w9j5.onrender.com/api';

// HTML elements
const loginSection = document.getElementById('loginSection');
const dashboardSection = document.getElementById('dashboardSection');
const loginForm = document.getElementById('adminLoginForm');
const adminPassword = document.getElementById('adminPassword');
const loginMessage = document.getElementById('loginMessage');
const logoutButton = document.getElementById('logoutButton');
const requestsTable = document.getElementById('requestsTable');
const paymentsTable = document.getElementById('paymentsTable');

// API helper
async function apiRequest(endpoint, options = {}) {
  const response = await fetch(API_URL + endpoint, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers
    }
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong.');
  }

  return data;
}

// Show dashboard

function showDashboard() {
  loginSection.classList.add('hidden');
  dashboardSection.classList.remove('hidden');

  loadStatistics();
  loadRequests();
  loadPayments();
}


// Show login
function showLogin() {
  dashboardSection.classList.add('hidden');
  loginSection.classList.remove('hidden');
}

// Admin login
loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  loginMessage.textContent = 'Checking login...';

  try {
    await apiRequest('/admin/login', {
      method: 'POST',
      body: JSON.stringify({
        password: adminPassword.value
      })
    });

    adminPassword.value = '';
    loginMessage.textContent = '';

    showDashboard();

  } catch (error) {
    loginMessage.textContent = error.message;
  }
});

// Load dashboard statistics
async function loadStatistics() {
  try {
    const data = await apiRequest('/admin/stats');
    const stats = data.stats;

    document.getElementById('totalRequests').textContent =
      stats.totalRequests;

    document.getElementById('pendingRequests').textContent =
      stats.pendingRequests;

    document.getElementById('inProgressRequests').textContent =
      stats.inProgressRequests;

    document.getElementById('completedRequests').textContent =
      stats.completedRequests;

    document.getElementById('totalPayments').textContent =
      '₹' + (stats.totalAmount / 100).toLocaleString('en-IN', {
        minimumFractionDigits: 2
      });

  } catch (error) {
    console.error('Statistics loading error:', error.message);
  }
}


// Request search and filter controls
const requestSearch = document.getElementById('requestSearch');
const statusFilter = document.getElementById('statusFilter');

let allRequests = [];
let currentPage = 1;
const requestsPerPage = 10;
// Load typing requests
async function loadRequests() {
  requestsTable.textContent = 'Loading requests...';

  try {
    const data = await apiRequest('/admin/requests');
    allRequests = data.requests;
displayRequests();
return;

   requestsTable.replaceChildren();

const totalPages = Math.max(1, Math.ceil(filteredRequests.length / requestsPerPage));

if (currentPage > totalPages) {
  currentPage = totalPages;
}

const startIndex = (currentPage - 1) * requestsPerPage;

const paginatedRequests = filteredRequests.slice(
  startIndex,
  startIndex + requestsPerPage
);
    if (!data.requests.length) {
      requestsTable.textContent = 'No typing requests found.';
      return;
    }

    data.requests.forEach(request => {
      const row = document.createElement('tr');

      const status = request.status.toLowerCase() === 'submitted'
        ? 'Submitted'
        : request.status;

      const statuses = [
        'Submitted',
        'Pending',
        'In Progress',
        'Completed'
      ];

      row.innerHTML = `
        <td>${request.id}</td>
        <td>${escapeHTML(request.customer_name || 'N/A')}</td>
        <td>${escapeHTML(request.customer_email || 'N/A')}</td>
        <td>${escapeHTML(request.service_type)}</td>
        <td>${request.page_count || 'N/A'}</td>
        <td>${escapeHTML(request.deadline || 'N/A')}</td>
        <td>
          <select class="status-select">
            ${statuses.map(item => `
              <option value="${item}" ${item === status ? 'selected' : ''}>
                ${item}
              </option>
            `).join('')}
          </select>
        </td>
        <td>
          ${request.document_id
            ? `<button class="download-button" type="button">Download</button>`
            : 'No file'}
        </td>
      `;

      const statusSelect = row.querySelector('.status-select');

      statusSelect.addEventListener('change', () => {
        updateRequestStatus(request.id, statusSelect.value, statusSelect);
      });

      const downloadButton = row.querySelector('.download-button');

      if (downloadButton) {
        downloadButton.addEventListener('click', () => {
          downloadDocument(request.document_id);
        });
      }

      requestsTable.appendChild(row);
    });

  } catch (error) {
    requestsTable.textContent = error.message;
  }
}


// Display filtered and paginated requests
function displayRequests() {
  const searchText = requestSearch.value.toLowerCase().trim();
  const selectedStatus = statusFilter.value;

  const filteredRequests = allRequests.filter(request => {
    const matchesSearch =
      (request.customer_name || '').toLowerCase().includes(searchText) ||
      (request.customer_email || '').toLowerCase().includes(searchText) ||
      (request.service_type || '').toLowerCase().includes(searchText);

    const requestStatus = request.status.toLowerCase() === 'submitted'
      ? 'Submitted'
      : request.status;

    const matchesStatus =
      selectedStatus === 'all' || requestStatus === selectedStatus;

    return matchesSearch && matchesStatus;
  });

  // Pagination calculations
  const totalPages = Math.max(
    1,
    Math.ceil(filteredRequests.length / requestsPerPage)
  );

  if (currentPage > totalPages) {
    currentPage = totalPages;
  }

  const startIndex = (currentPage - 1) * requestsPerPage;

  const paginatedRequests = filteredRequests.slice(
    startIndex,
    startIndex + requestsPerPage
  );

  requestsTable.replaceChildren();

  if (filteredRequests.length === 0) {
    requestsTable.innerHTML = `
      <tr>
        <td colspan="8">No matching requests found.</td>
      </tr>
    `;
  } else {
    paginatedRequests.forEach(request => {
      const row = document.createElement('tr');

      const status = request.status.toLowerCase() === 'submitted'
        ? 'Submitted'
        : request.status;

      const statuses = [
        'Submitted',
        'Pending',
        'In Progress',
        'Completed'
      ];

      row.innerHTML = `
        <td>${request.id}</td>
        <td>${escapeHTML(request.customer_name || 'N/A')}</td>
        <td>${escapeHTML(request.customer_email || 'N/A')}</td>
        <td>${escapeHTML(request.service_type)}</td>
        <td>${request.page_count || 'N/A'}</td>
        <td>${escapeHTML(request.deadline || 'N/A')}</td>
        <td>
          <select class="status-select">
            ${statuses.map(item => `
              <option value="${item}" ${item === status ? 'selected' : ''}>
                ${item}
              </option>
            `).join('')}
          </select>
        </td>
        <td>
          ${request.document_id
            ? `<button class="download-button" type="button">Download</button>`
            : 'No file'}
        </td>
      `;

      const statusSelect = row.querySelector('.status-select');

      statusSelect.addEventListener('change', () => {
        updateRequestStatus(request.id, statusSelect.value, statusSelect);
      });

      const downloadButton = row.querySelector('.download-button');

      if (downloadButton) {
        downloadButton.addEventListener('click', () => {
          downloadDocument(request.document_id);
        });
      }

      requestsTable.appendChild(row);
    });
  }

  // Update pagination controls
  document.getElementById('pageInfo').textContent =
    `Page ${currentPage} of ${totalPages}`;

  document.getElementById('previousPage').disabled =
    currentPage === 1;

  document.getElementById('nextPage').disabled =
    currentPage === totalPages;
}



// Search and status filter events
requestSearch.addEventListener('input', () => {
  currentPage = 1;
  displayRequests();
});

statusFilter.addEventListener('change', () => {
  currentPage = 1;
  displayRequests();
});

document.getElementById('previousPage').addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    displayRequests();
  }
});

document.getElementById('nextPage').addEventListener('click', () => {
  currentPage++;
  displayRequests();
});

// Update request status
async function updateRequestStatus(id, status, selectElement) {
  selectElement.disabled = true;

  try {
    await apiRequest(`/admin/requests/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
loadStatistics();

    alert('Request status updated successfully!');

  } catch (error) {
    alert(error.message);
    loadRequests();

  } finally {
    selectElement.disabled = false;
  }
}


// Download customer document
function downloadDocument(id) {
  window.location.href =
    `${API_URL}/admin/documents/${id}/download`;
}
// Load payments
async function loadPayments() {
  paymentsTable.textContent = 'Loading payments...';

  try {
    const data = await apiRequest('/admin/payments');

    paymentsTable.replaceChildren();

    if (!data.payments.length) {
      paymentsTable.textContent = 'No payments found.';
      return;
    }

    data.payments.forEach(payment => {
      const row = document.createElement('tr');

      row.innerHTML = `
        <td>${payment.id}</td>
        <td>${payment.user_id || 'Guest'}</td>
        <td>${escapeHTML(payment.package_key)}</td>
        <td>₹${(payment.amount / 100).toFixed(2)}</td>
        <td>${escapeHTML(payment.razorpay_payment_id || 'Pending')}</td>
        <td>${escapeHTML(payment.status)}
          ${payment.verified ? '(Verified)' : ''}
        </td>
        <td>${escapeHTML(payment.created_at)}</td>
      `;

      paymentsTable.appendChild(row);
    });

  } catch (error) {
    paymentsTable.textContent = error.message;
  }
}

// Escape customer/database text before displaying it
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

// Admin logout
logoutButton.addEventListener('click', async () => {
  try {
    await apiRequest('/admin/logout', {
      method: 'POST'
    });

    showLogin();

  } catch (error) {
    alert(error.message);
  }
});

// Check existing admin session when page opens
async function checkAdminSession() {
  try {
    await apiRequest('/admin/me');
    showDashboard();

  } catch (error) {
    showLogin();
  }
}

checkAdminSession();
