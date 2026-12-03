

'use strict';
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');
const nodemailer = require('nodemailer');
const Razorpay = require('razorpay');
const bcrypt = require('bcryptjs');
const session = require('express-session');const PgSession = require('connect-pg-simple')(session);
const db = require('./db-postgres');
const supabase = require('./supabase-storage');
const path = require('path');

const app = express();

app.use(express.static(path.join(__dirname, 'public')));

app.set('trust proxy', 1);
const emailTransporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});
const PORT = Number(process.env.PORT || 3000);
// Customer document upload folder
const uploadDir = path.join(__dirname, 'private-uploads');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
// Allowed customer document types
const allowedMimeTypes = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'image/jpeg',
  'image/png'
];

// Secure upload configuration
const storage = multer.diskStorage({
  destination: function (req, file, callback) {
    callback(null, uploadDir);
  },

  filename: function (req, file, callback) {
    const uniqueName = crypto.randomUUID();
    const extension = path.extname(file.originalname).toLowerCase();

    callback(null, uniqueName + extension);
  }
});

const upload = multer({
  storage: storage,

 limits: { fileSize: 100 * 1024 * 1024 },

  fileFilter: function (req, file, callback) {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      return callback(
        new Error('Only PDF, Word, TXT, JPG and PNG files are allowed.')
      );
    }

    callback(null, true);
  }
});
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  'http://127.0.0.1:5500,http://localhost:5500,http://127.0.0.1:5501,http://localhost:5501'
)
  .split(',')
  .map(origin => origin.trim());

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '20kb' }));

// Persistent customer login sessions
app.use(session({
  store: new PgSession({
    pool: db,
    tableName: 'user_sessions',
    createTableIfMissing: true
  }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
  httpOnly: true,
  secure: true,
  sameSite: 'none',
  maxAge: 24 * 60 * 60 * 1000
}
}));
const packages = {
  basic: { name: 'Basic', amount: 19900 },
  standard: { name: 'Standard', amount: 49900 },
  premium: { name: 'Premium', amount: 99900 }
};
let razorpay = null;
if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
  razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
}

app.get('/api/health', (_req, res) => res.json({ ok: true, paymentConfigured: Boolean(razorpay) }));

app.get('/api/subscription', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({
      authenticated: false,
      active: false
    });
  }

  try {
    const result = await db.query(
      `SELECT package_key, started_at, expires_at
       FROM subscriptions
       WHERE user_id = $1
         AND status = 'active'
         AND expires_at > NOW()
       ORDER BY expires_at DESC
       LIMIT 1`,
      [req.session.userId]
    );

    const subscription = result.rows[0] || null;

    return res.json({
      authenticated: true,
      active: Boolean(subscription),
      subscription
    });

  } catch (error) {
    console.error('Subscription check failed:', error.message);

    return res.status(500).json({
      error: 'Could not check subscription.'
    });
  }
});

/* ADMIN AUTHENTICATION */

// Protect admin-only API routes
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin === true) {
    return next();
  }

  return res.status(401).json({
    success: false,
    error: 'Admin login required.'
  });
}

// Admin login
app.post('/api/admin/login', async (req, res) => {
  const { password } = req.body || {};
  const adminHash = process.env.ADMIN_PASSWORD_HASH;

  if (!adminHash || typeof password !== 'string' || !password) {
    return res.status(400).json({
      success: false,
      error: 'Please enter your admin password.'
    });
  }

  try {
    const validPassword = await bcrypt.compare(password, adminHash);

    if (!validPassword) {
      return res.status(401).json({
        success: false,
        error: 'Incorrect admin password.'
      });
    }

    req.session.regenerate(err => {
      if (err) {
        return res.status(500).json({
          success: false,
          error: 'Could not create admin session.'
        });
      }

      req.session.isAdmin = true;

      req.session.save(saveError => {
        if (saveError) {
          return res.status(500).json({
            success: false,
            error: 'Could not save admin session.'
          });
        }

        res.json({
          success: true,
          message: 'Admin login successful.'
        });
      });
    });

  } catch (error) {
    console.error('Admin login error:', error.message);

    res.status(500).json({
      success: false,
      error: 'Admin login failed.'
    });
  }
});

// Check admin login
app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({
    success: true,
    isAdmin: true
  });
});

// Admin logout
app.post('/api/admin/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      return res.status(500).json({
        success: false,
        error: 'Could not log out.'
      });
    }

    res.clearCookie('connect.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: false
    });

    res.json({
      success: true,
      message: 'Admin logged out.'
    });
  });
});

/* ADMIN: VIEW ALL TYPING REQUESTS */

app.get('/api/admin/requests', requireAdmin, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        sr.id,
        sr.customer_name,
        sr.customer_email,
        sr.service_type,
        sr.description,
        sr.page_count,
        sr.deadline,
        sr.status,
        sr.created_at,
        d.id AS document_id,
        d.original_name,
        d.size_bytes
      FROM service_requests sr
      LEFT JOIN documents d ON d.request_id = sr.id
      ORDER BY sr.created_at DESC
    `);

    res.json({
      success: true,
      requests: result.rows
    });

  } catch (error) {
    console.error('Admin requests error:', error.message);

    res.status(500).json({
      success: false,
      error: 'Could not load typing requests.'
    });
  }
});


/* ADMIN: UPDATE REQUEST STATUS */

app.patch('/api/admin/requests/:id/status', requireAdmin, async (req, res) => {
  try {
    const requestId = Number(req.params.id);
    const { status } = req.body || {};

    const allowedStatuses = [
      'Submitted',
      'Pending',
      'In Progress',
      'Completed'
    ];

    if (!Number.isInteger(requestId) || requestId <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request ID.'
      });
    }

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request status.'
      });
    }

    const result = await db.query(`
      UPDATE service_requests
      SET status = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING id
    `, [status, requestId]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: 'Request not found.'
      });
    }

    res.json({
      success: true,
      message: 'Request status updated successfully.'
    });

  } catch (error) {
    console.error('Admin status update error:', error.message);

    res.status(500).json({
      success: false,
      error: 'Could not update request status.'
    });
  }
});
/* ADMIN: VIEW ALL PAYMENTS */

app.get('/api/admin/payments', requireAdmin, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        user_id,
        package_key,
        razorpay_order_id,
        razorpay_payment_id,
        amount,
        currency,
        status,
        verified,
        created_at
      FROM payments
      ORDER BY created_at DESC
    `);

    res.json({
      success: true,
      payments: result.rows
    });

  } catch (error) {
    console.error('Admin payments error:', error.message);

    res.status(500).json({
      success: false,
      error: 'Could not load payments.'
    });
  }
});
 
/* ADMIN: DOWNLOAD CUSTOMER DOCUMENT */

app.get('/api/admin/documents/:id/download', requireAdmin, async (req, res) => {
  try {
    const documentId = Number(req.params.id);

    if (!Number.isInteger(documentId) || documentId <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid document ID.'
      });
    }

    const result = await db.query(`
      SELECT storage_path, original_name
      FROM documents
      WHERE id = $1
    `, [documentId]);

    const document = result.rows[0];

    if (!document || !document.storage_path) {
      return res.status(404).json({
        success: false,
        error: 'Document not found.'
      });
    }

    const { data, error } = await supabase.storage
      .from('private-documents')
      .download(document.storage_path);

    if (error) throw error;

    const fileBuffer = Buffer.from(await data.arrayBuffer());
    const filename = path.basename(document.original_name);

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
    );

    return res.send(fileBuffer);

  } catch (error) {
    console.error('Admin document download error:', error.message);

    return res.status(500).json({
      success: false,
      error: 'Could not download document.'
    });
  }
});
/* ADMIN: DASHBOARD STATISTICS */

app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  try {
    const requestResult = await db.query(`
      SELECT
        COUNT(*) AS "totalRequests",
        COUNT(*) FILTER (
          WHERE LOWER(status) IN ('submitted', 'pending')
        ) AS "pendingRequests",
        COUNT(*) FILTER (
          WHERE LOWER(status) = 'in progress'
        ) AS "inProgressRequests",
        COUNT(*) FILTER (
          WHERE LOWER(status) = 'completed'
        ) AS "completedRequests"
      FROM service_requests
    `);

    const paymentResult = await db.query(`
      SELECT
        COUNT(*) AS "successfulPayments",
        COALESCE(SUM(amount), 0) AS "totalAmount"
      FROM payments
      WHERE verified = true
        AND LOWER(status) = 'captured'
    `);

    const requestStats = requestResult.rows[0];
    const paymentStats = paymentResult.rows[0];

    res.json({
      success: true,
      stats: {
        totalRequests: Number(requestStats.totalRequests),
        pendingRequests: Number(requestStats.pendingRequests),
        inProgressRequests: Number(requestStats.inProgressRequests),
        completedRequests: Number(requestStats.completedRequests),
        successfulPayments: Number(paymentStats.successfulPayments),
        totalAmount: Number(paymentStats.totalAmount)
      }
    });

  } catch (error) {
    console.error('Admin statistics error:', error.message);

    res.status(500).json({
      success: false,
      error: 'Could not load dashboard statistics.'
    });
  }
});


/* CUSTOMER REGISTRATION */

app.post('/api/register', async (req, res) => {
  const { name, email, password } = req.body || {};

  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.trim().length > 100
  ) {
    return res.status(400).json({ error: 'Please enter a valid name.' });
  }

  if (
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    email.trim().length > 160
  ) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  if (
    typeof password !== 'string' ||
    password.length < 8 ||
    password.length > 128
  ) {
    return res.status(400).json({
      error: 'Password must contain between 8 and 128 characters.'
    });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await db.query(
      'SELECT id FROM users WHERE LOWER(email) = $1',
      [normalizedEmail]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        error: 'An account with this email already exists.'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await db.query(`
      INSERT INTO users (name, email, password_hash)
      VALUES ($1, $2, $3)
      RETURNING id
    `, [name.trim(), normalizedEmail, passwordHash]);

    const userId = result.rows[0].id;
    req.session.userId = userId;

    return req.session.save(err => {
      if (err) {
        console.error('Session save failed:', err.message);
        return res.status(500).json({
          error: 'Account created, but login could not be completed. Please log in.'
        });
      }

      res.status(201).json({
        success: true,
        user: {
          id: userId,
          name: name.trim(),
          email: normalizedEmail
        }
      });
    });

  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        error: 'An account with this email already exists.'
      });
    }

    console.error('Registration failed:', error.message);
    res.status(500).json({ error: 'Could not create your account.' });
  }
});


/* CUSTOMER LOGIN */

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !email.trim() ||
    !password ||
    email.length > 160 ||
    password.length > 128
  ) {
    return res.status(400).json({
      error: 'Please enter your email and password.'
    });
  }

  try {
    const result = await db.query(`
      SELECT id, name, email, password_hash
      FROM users
      WHERE LOWER(email) = $1
    `, [email.trim().toLowerCase()]);

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({
        error: 'Invalid email or password.'
      });
    }

    req.session.regenerate(err => {
      if (err) {
        console.error('Session regeneration failed:', err.message);
        return res.status(500).json({
          error: 'Could not start your session.'
        });
      }

      req.session.userId = user.id;

      req.session.save(saveError => {
        if (saveError) {
          console.error('Session save failed:', saveError.message);
          return res.status(500).json({
            error: 'Could not complete login.'
          });
        }

        res.json({
          success: true,
          user: {
            id: user.id,
            name: user.name,
            email: user.email
          }
        });
      });
    });

  } catch (error) {
    console.error('Login failed:', error.message);
    res.status(500).json({ error: 'Could not log in.' });
  }
});


/* CHECK CURRENT LOGIN */

app.get('/api/me', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ authenticated: false });
  }

  try {
    const result = await db.query(`
      SELECT id, name, email, created_at
      FROM users
      WHERE id = $1
    `, [req.session.userId]);

    const user = result.rows[0];

    if (!user) {
      return req.session.destroy(() => {
        res.status(401).json({ authenticated: false });
      });
    }

    res.json({
      authenticated: true,
      user
    });

  } catch (error) {
    console.error('Current login check failed:', error.message);
    res.status(500).json({ error: 'Could not check login.' });
  }
});


/* CUSTOMER LOGOUT */

app.post('/api/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.error('Logout failed:', err.message);
      return res.status(500).json({
        error: 'Could not log out.'
      });
    }

    res.clearCookie('connect.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: false
    });

    res.json({
      success: true,
      message: 'Logged out successfully.'
    });
  });
});


app.post('/api/create-order', async (req, res) => {
  if (!razorpay) {
    return res.status(503).json({
      error: 'Razorpay is not configured. Add test keys to your .env file and restart the server.'
    });
  }

  
  const { packageKey } = req.body || {};

  try {
    if (!req.session.userId) {
      return res.status(401).json({
        error: 'Please log in or register before purchasing a package.'
      });
    }

    const userResult = await db.query(
      'SELECT id, name, email FROM users WHERE id = $1',
      [req.session.userId]
    );

    const loggedInUser = userResult.rows[0] || null;

    if (!loggedInUser) {
      return res.status(401).json({
        error: 'Please log in again.'
      });
    }


    const selected = packages[packageKey];

    if (!selected) {
      return res.status(400).json({
        error: 'Please choose a valid package.'
      });
    }

    
    const order = await razorpay.orders.create({
      amount: selected.amount,
      currency: 'INR',
      receipt: `sd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
     notes: {
  packageKey,
  customerName: loggedInUser.name,
  customerEmail: loggedInUser.email
}
    });

    await db.query(
      `INSERT INTO payments (
        user_id,
        package_key,
        razorpay_order_id,
        amount,
        currency,
        status,
        verified
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        loggedInUser ? loggedInUser.id : null,
        packageKey,
        order.id,
        selected.amount,
        'INR',
        'created',
        false
      ]
    );

    return res.json({
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency
    });

  } catch (error) {
    console.error('Create order failed:', error.message);

    return res.status(500).json({
      error: 'Could not create payment order. Please try again.'
    });
  }
});


// Submit a typing service request
app.post('/api/typing-request', upload.single('documentFile'), async (req, res) => {
  const uploadedFile = req.file;
  let client;
  let transactionStarted = false;
  let cloudFilePath = null;

  try {
    const {
      customerName,
      customerEmail,
      serviceType,
      pageCount,
      deadline,
      details
    } = req.body;

    if (
      !customerName?.trim() ||
      !customerEmail?.trim() ||
      !serviceType?.trim() ||
      !details?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please fill in all required fields.'
      });
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(customerEmail.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address.'
      });
    }

    const pages = pageCount ? Number(pageCount) : null;

    if (
      pages !== null &&
      (!Number.isInteger(pages) || pages < 1 || pages > 10000)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Page count must be between 1 and 10000.'
      });
    }

    client = await db.connect();

    await client.query('BEGIN');
    transactionStarted = true;
console.log('STEP 1: Inserting service request into PostgreSQL...');
    const requestResult = await client.query(
      `INSERT INTO service_requests (
        user_id,
        customer_name,
        customer_email,
        service_type,
        description,
        page_count,
        deadline
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id`,
      [
        req.session?.userId || null,
        customerName.trim(),
        customerEmail.trim(),
        serviceType.trim(),
        details.trim(),
        pages,
        deadline || null
      ]
    );

    const requestId = requestResult.rows[0].id;
console.log('STEP 1 SUCCESS: Service request inserted. ID:', requestId);

    if (uploadedFile) {
      cloudFilePath = `${requestId}/${uploadedFile.filename}`;

      const fileBuffer = fs.readFileSync(uploadedFile.path);

      console.log('STEP 2: Uploading file to Supabase Storage...');

const { error: uploadError } = await supabase
  .storage
  .from('private-documents')
  .upload(cloudFilePath, fileBuffer, {
    contentType: uploadedFile.mimetype,
    upsert: false
  });

if (uploadError) {
  console.error('STEP 2 FAILED:', uploadError);
  throw uploadError;
}

console.log('STEP 2 SUCCESS: File uploaded.');
console.log('STEP 3: Inserting document details into PostgreSQL...');
      await client.query(
        `INSERT INTO documents (
          request_id,
          original_name,
          stored_name,
          storage_path,
          mime_type,
          size_bytes
        )
        VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          requestId,
          path.basename(uploadedFile.originalname),
          uploadedFile.filename,
          cloudFilePath,
          uploadedFile.mimetype,
          uploadedFile.size
        ]
      );
console.log('STEP 3 SUCCESS: Document details inserted.');
    }

    await client.query('COMMIT');
    transactionStarted = false;

    if (uploadedFile && fs.existsSync(uploadedFile.path)) {
      fs.unlinkSync(uploadedFile.path);
    }

    
    // Send notification to website owner using Resend
    try {
console.log('Notification recipient:', process.env.OWNER_EMAIL);
      const emailResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: 'Smart Document Hub <onboarding@resend.dev>',
          to: [process.env.OWNER_EMAIL],
          subject: 'New Smart Document Typing Request',
          text: `
New customer typing request!

Request ID: ${requestId}
Customer Name: ${customerName}
Customer Email: ${customerEmail}
Service: ${serviceType}
Pages: ${pages || 'Not specified'}
Deadline: ${deadline || 'Not specified'}

Project Details:
${details}
          `
        })
      });

      const emailResult = await emailResponse.json();

      if (!emailResponse.ok) {
        throw new Error(
          emailResult.message || `Resend API error: ${emailResponse.status}`
        );
      }

      console.log('Owner email sent successfully:', emailResult.id);

    } catch (emailError) {
      console.error('Owner email notification failed:', emailError.message);
    }


    return res.status(201).json({
      success: true,
      message: 'Your typing service request was submitted successfully!',
      requestId
    });

  } catch (error) {
    if (transactionStarted && client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Database rollback failed:', rollbackError.message);
      }
    }

    if (cloudFilePath) {
      try {
        await supabase
          .storage
          .from('private-documents')
          .remove([cloudFilePath]);
      } catch (storageError) {
        console.error('Storage cleanup failed:', storageError.message);
      }
    }

    if (uploadedFile && fs.existsSync(uploadedFile.path)) {
      try {
        fs.unlinkSync(uploadedFile.path);
      } catch (fileError) {
        console.error('Temporary file cleanup failed:', fileError.message);
      }
    }

    console.error('Typing request error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to submit your request. Please try again.'
    });

  } finally {
    if (client) {
      client.release();
    }
  }
});

app.post('/api/verify-payment', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({
      verified: false,
      error: 'Please log in before verifying your payment.'
    });
  }

  if (!process.env.RAZORPAY_KEY_SECRET) {
    return res.status(503).json({
      verified: false,
      error: 'Payment verification is not configured.'
    });
  }

  const {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: signature,
    packageKey
  } = req.body || {};

  if (
    ![orderId, paymentId, signature, packageKey].every(
      value => typeof value === 'string' && value.length > 0
    )
  ) {
    return res.status(400).json({
      verified: false,
      error: 'Missing payment verification fields.'
    });
  }

  

  if (!selected) {
    return res.status(400).json({
      verified: false,
      error: 'Invalid package.'
    });
  }

  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuffer = Buffer.from(expected, 'hex');
  const receivedBuffer = Buffer.from(signature, 'hex');
const selected = packages[packageKey];
  if (
    expectedBuffer.length !== receivedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
  ) {
    return res.status(400).json({
      verified: false,
      error: 'Payment signature did not match.'
    });
  }

  try {
    const [order, payment] = await Promise.all([
      razorpay.orders.fetch(orderId),
      razorpay.payments.fetch(paymentId)
    ]);

    if (order.id !== orderId || payment.order_id !== orderId) {
      return res.status(400).json({
        verified: false,
        error: 'Payment does not match the order.'
      });
    }

    if (
      order.notes?.packageKey !== packageKey ||
      order.amount !== selected.amount ||
      payment.amount !== selected.amount ||
      order.currency !== 'INR' ||
      payment.currency !== 'INR'
    ) {
      return res.status(400).json({
        verified: false,
        error: 'Payment amount or package does not match.'
      });
    }

    if (payment.status !== 'captured') {
      return res.status(409).json({
        verified: false,
        error: 'Payment is not captured yet.'
      });
    }

    const localResult = await db.query(
      `SELECT id, user_id, package_key
       FROM payments
       WHERE razorpay_order_id = $1`,
      [orderId]
    );

    const localPayment = localResult.rows[0];

    if (!localPayment || localPayment.package_key !== packageKey) {
      return res.status(404).json({
        verified: false,
        error: 'Payment order was not found in our records.'
      });
    }

    if (
  !localPayment.user_id ||
  Number(localPayment.user_id) !== Number(req.session.userId)
)
{
      return res.status(403).json({
        verified: false,
        error: 'This payment belongs to another customer account.'
      });
    }

    
    const client = await db.connect();

    try {
      await client.query('BEGIN');

      // Lock the payment record to prevent duplicate processing.
      const lockedResult = await client.query(
        `SELECT id, user_id, package_key
         FROM payments
         WHERE id = $1
         FOR UPDATE`,
        [localPayment.id]
      );

      const lockedPayment = lockedResult.rows[0];

      if (
        !lockedPayment ||
        Number(lockedPayment.user_id) !== Number(req.session.userId) ||
        lockedPayment.package_key !== packageKey
      ) {
        throw new Error('Payment record validation failed.');
      }

      await client.query(
        `UPDATE payments
         SET razorpay_payment_id = $1,
             status = 'captured',
             verified = true
         WHERE id = $2`,
        [payment.id, lockedPayment.id]
      );

      // Create a 30-day subscription only once per payment.
      await client.query(
        `INSERT INTO subscriptions
          (user_id, package_key, amount, status,
           razorpay_payment_id, started_at, expires_at)
         VALUES
          ($1, $2, $3, 'active', $4, NOW(), NOW() + INTERVAL '30 days')
         ON CONFLICT (razorpay_payment_id) DO NOTHING`,
        [req.session.userId, packageKey, selected.amount, payment.id]
      );

      await client.query('COMMIT');

    } catch (transactionError) {
      await client.query('ROLLBACK');
      throw transactionError;
    } finally {
      client.release();
    }


    return res.json({
      verified: true,
      packageKey,
      packageName: selected.name,
      paymentId: payment.id,
      amount: payment.amount,
      currency: payment.currency
    });

  } catch (error) {
    console.error(
      'Verify payment failed:',
      error?.error?.description || error?.message || error
    );

    return res.status(502).json({
      verified: false,
error: 'Could not confirm payment with Razorpay.'
    });
  }
});
app.use((error, _req, res, _next) => { console.error(error.message); res.status(500).json({ error: 'Unexpected server error.' }); });
app.listen(PORT, () => console.log(`Smart Document payment API listening on http://localhost:${PORT}`));
