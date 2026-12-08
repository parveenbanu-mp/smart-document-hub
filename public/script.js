'use strict';

const API_URL = 'https://smart-document-hub-w9j5.onrender.com/api';

let hasActiveSubscription = false;

const FREE_TOOL_LIMIT = 3;
const FREE_USAGE_KEY = 'smartDocumentFreeUses';

function getFreeToolUses() {
    return Number(localStorage.getItem(FREE_USAGE_KEY) || 0);
}

function recordFreeToolUse() {
    if (hasActiveSubscription) return;

    const currentUses = getFreeToolUses();

    localStorage.setItem(
        FREE_USAGE_KEY,
        String(currentUses + 1)
    );
}

async function checkSubscriptionStatus() {
    try {
        const response = await fetch(`${API_URL}/subscription`, {
            credentials: 'include'
        });

        if (!response.ok) {
            hasActiveSubscription = false;
            return;
        }

        const data = await response.json();
        hasActiveSubscription = Boolean(data.active);

    } catch (error) {
        console.error('Subscription check failed:', error);
        hasActiveSubscription = false;
    }
}

const subscriptionCheckPromise = checkSubscriptionStatus();


async function canUseFreeTool() {
    await subscriptionCheckPromise;

    if (hasActiveSubscription) {
        return true;
    }

    if (getFreeToolUses() >= FREE_TOOL_LIMIT) {
        alert('You have used your 3 free operations. Please upgrade to Premium to continue.');
        window.location.href = 'premium.html';
        return false;
    }

    return true;
}
// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const fileInput = document.getElementById('fileInput');
const convertButton = document.getElementById('convertButton');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const documentText = document.getElementById('documentText');
const progressContainer = document.getElementById('progressContainer');
const progressBar = document.getElementById('progressBar');
const downloadButton = document.getElementById('downloadButton');
const clearButton = document.getElementById('clearButton');
const copyButton = document.getElementById('copyButton');
const downloadWordButton = document.getElementById('downloadWordButton');
const downloadPdfButton = document.getElementById('downloadPdfButton');
const wordCount = document.getElementById('wordCount');
const charCount = document.getElementById('charCount');
const dropArea = document.getElementById('dropArea');
const findInput = document.getElementById('findInput');
const replaceInput = document.getElementById('replaceInput');
const findButton = document.getElementById('findButton');
const replaceButton = document.getElementById('replaceButton');
const replaceAllButton = document.getElementById('replaceAllButton');

const statusMessage = document.createElement('p');
statusMessage.id = 'statusMessage';
statusMessage.setAttribute('role', 'status');
statusMessage.setAttribute('aria-live', 'polite');
documentText.parentNode.insertBefore(statusMessage, documentText);

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.style.color = isError ? '#b42318' : '#247044';
}

function updateTextStats() {
  const text = documentText.value;
  wordCount.textContent = text.trim() ? text.trim().split(/\s+/).length : 0;
  // Count all characters, including spaces, to match the label's usual meaning.
  charCount.textContent = text.length;
}

documentText.addEventListener('input', updateTextStats);

function showSelectedFile(file) {
  if (!file) {
    fileName.textContent = '';
    fileSize.textContent = '';
    return;
  }
  fileName.textContent = `Selected file: ${file.name}`;
  fileSize.textContent = `Size: ${(file.size / 1024).toFixed(2)} KB`;
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('The file could not be read.'));
    reader.readAsText(file);
  });
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('The file could not be read.'));
    reader.readAsArrayBuffer(file);
  });
}

async function extractPdfText(file) {
  if (!window.pdfjsLib) throw new Error('PDF reader library did not load. Check your internet connection and reload the page.');
  const buffer = await readFileAsArrayBuffer(file);
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages = [];
  // Await each page in order so the extracted text stays in document order.
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    setStatus(`Reading PDF page ${pageNumber} of ${pdf.numPages}...`);
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(content.items.map(item => item.str).join(' '));
  }
  return pages.join('\n\n');
}

async function extractDocxText(file) {
  if (!window.mammoth) throw new Error('DOCX reader library did not load. Check your internet connection and reload the page.');
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

async function extractImageText(file) {
  if (!window.Tesseract) throw new Error('OCR library did not load. Check your internet connection and reload the page.');
  const result = await Tesseract.recognize(file, 'eng', {
    logger(info) {
      if (info.status === 'recognizing text') {
        progressContainer.style.display = 'block';
        progressBar.style.width = `${Math.round(info.progress * 100)}%`;
        setStatus(`Reading image... ${Math.round(info.progress * 100)}%`);
      }
    }
  });
  return result.data.text;
}


convertButton.addEventListener("click", async function () {

    if (fileInput.files.length === 0) {
        alert("Please select a document first.");
        return;
    }

   if (!(await canUseFreeTool())) return;
    console.log("Step 1: Free tool check passed");

    const file = fileInput.files[0];

    convertButton.disabled = true;
    showSelectedFile(file);

    progressContainer.style.display = "none";
    progressBar.style.width = "0%";

    setStatus("⏳ Converting document... Please wait.");

    try {
        const name = file.name.toLowerCase();
        let extractedText = "";

        if (name.endsWith(".txt") || file.type === "text/plain") {
            extractedText = await readFileAsText(file);

        } else if (name.endsWith(".pdf") || file.type === "application/pdf") {
console.log("Step 2: Starting PDF extraction");

extractedText = await extractPdfText(file);

console.log("Step 3: PDF extraction completed", extractedText);

        } else if (name.endsWith(".docx")) {
            extractedText = await extractDocxText(file);

} else if (/\.(jpg|jpeg|png)$/i.test(name) || file.type.startsWith("image/")) {
              progressContainer.style.display = "block";
            extractedText = await extractImageText(file);

        } else if (name.endsWith(".doc")) {
            throw new Error(
                "Legacy .doc files are not supported. Please save as .docx."
            );

        } else {
            throw new Error(
                "Unsupported file. Please use TXT, PDF, DOCX, JPG, or PNG."
            );
        }

        documentText.value = extractedText;
        updateTextStats();

        recordFreeToolUse();

        setStatus("✅ Conversion completed successfully!");

    } catch (error) {
        console.error("Conversion error:", error);

        setStatus(
            error.message || "Unable to convert this file.",
            true
        );

    } finally {
        convertButton.disabled = false;

        window.setTimeout(() => {
            progressContainer.style.display = "none";
            progressBar.style.width = "0%";
        }, 900);
    }

});
function downloadBlob(blob, filename) {

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
function requireText() {
  if (!documentText.value.trim()) {
    setStatus('There is no text to download. Convert a document or enter some text first.', true);
    return false;
  }
  return true;
}

downloadButton.addEventListener('click', () => {
  if (!requireText()) return;
  downloadBlob(new Blob([documentText.value], { type: 'text/plain;charset=utf-8' }), 'converted-document.txt');
  setStatus('Text file downloaded.');
});

downloadWordButton.addEventListener('click', async () => {
  console.log("TOP CONVERT BUTTON CLICKED");
alert("TOP CONVERTER BUTTON IS WORKING");
  if (!requireText()) return;
  if (!window.docx) {
    setStatus('Word document library did not load. Check your internet connection and reload the page.', true);
    return;
  }
  try {
    const paragraphs = documentText.value.split(/\r?\n/).map(line => new docx.Paragraph({
      children: [new docx.TextRun({ text: line })]
    }));
    const wordDoc = new docx.Document({ sections: [{ children: paragraphs }] });
    const blob = await docx.Packer.toBlob(wordDoc);
    downloadBlob(blob, 'converted-document.docx');
    setStatus('Word document downloaded.');
  } catch (error) {
    console.error('Word download error:', error);
    setStatus('Unable to create the Word document. Please try again.', true);
  }
});

downloadPdfButton.addEventListener('click', () => {
  if (!requireText()) return;
  if (!window.jspdf || !window.jspdf.jsPDF) {
    setStatus('PDF download library did not load. Check your internet connection and reload the page.', true);
    return;
  }
  try {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    const lines = pdf.splitTextToSize(documentText.value, 180);
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 15;
    const lineHeight = 7;
    let y = 20;
    lines.forEach(line => {
      if (y > pageHeight - margin) {
        pdf.addPage();
        y = 20;
      }
      pdf.text(line, margin, y);
      y += lineHeight;
    });
    pdf.save('converted-document.pdf');
    setStatus('PDF document downloaded.');
  } catch (error) {
    console.error('PDF download error:', error);
    setStatus('Unable to create the PDF. Please try again.', true);
  }
});

copyButton.addEventListener('click', async () => {
  if (!requireText()) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(documentText.value);
    } else {
      documentText.focus();
      documentText.select();
      const copied = document.execCommand('copy');
      documentText.setSelectionRange(documentText.value.length, documentText.value.length);
      if (!copied) throw new Error('Copy command was not available.');
    }
    setStatus('Text copied to clipboard.');
  } catch (error) {
    console.error('Copy error:', error);
    setStatus('Unable to copy automatically. Select the text and copy it manually.', true);
  }
});

clearButton.addEventListener('click', () => {
  documentText.value = '';
  fileInput.value = '';
  showSelectedFile(null);
  findInput.value = '';
  replaceInput.value = '';
  updateTextStats();
  progressContainer.style.display = 'none';
  progressBar.style.width = '0%';
  setStatus('Cleared. You can select another document.');
});

fileInput.addEventListener('change', () => showSelectedFile(fileInput.files[0]));

dropArea.addEventListener('dragover', event => {
  event.preventDefault();
  dropArea.classList.add('drag-over');
});
dropArea.addEventListener('dragleave', () => dropArea.classList.remove('drag-over'));
dropArea.addEventListener('drop', event => {
  event.preventDefault();
  dropArea.classList.remove('drag-over');
  const file = event.dataTransfer.files[0];
  if (!file) return;
  try {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.files = transfer.files;
    showSelectedFile(file);
    setStatus('File selected. Click Convert Document to continue.');
  } catch (error) {
    setStatus('Unable to attach the dropped file. Please use the file picker instead.', true);
  }
});

findButton.addEventListener('click', () => {
  const search = findInput.value;
  if (!search) {
    setStatus('Please enter text to find.', true);
    findInput.focus();
    return;
  }
  const index = documentText.value.toLocaleLowerCase().indexOf(search.toLocaleLowerCase());
  if (index === -1) {
    setStatus('Text not found.', true);
    return;
  }
  documentText.focus();
  documentText.setSelectionRange(index, index + search.length);
  setStatus('Text found and selected.');
});

replaceButton.addEventListener('click', () => {
  const search = findInput.value;
  if (!search) {
    setStatus('Please enter text to find.', true);
    findInput.focus();
    return;
  }
  const text = documentText.value;
  const index = text.toLocaleLowerCase().indexOf(search.toLocaleLowerCase());
  if (index === -1) {
    setStatus('Text not found.', true);
    return;
  }
  documentText.value = text.slice(0, index) + replaceInput.value + text.slice(index + search.length);
  updateTextStats();
  setStatus('First matching occurrence replaced.');
});

replaceAllButton.addEventListener('click', () => {
  const search = findInput.value;
  if (!search) {
    setStatus('Please enter text to find.', true);
    findInput.focus();
    return;
  }
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, 'gi');
  const text = documentText.value;
  const matches = text.match(regex);
  if (!matches) {
    setStatus('Text not found.', true);
    return;
  }
  documentText.value = text.replace(regex, () => replaceInput.value);
  updateTextStats();
  setStatus(`Replaced ${matches.length} occurrence(s).`);
});

progressContainer.style.display = 'none';
updateTextStats();




/* ===== MERGE AND SPLIT PDF TOOLS ===== */

(() => {
  const mergeButton = document.getElementById("mergePdfButton");
  const mergeInput = document.getElementById("mergePdfFiles");
  const mergeStatus = document.getElementById("mergePdfStatus");

  const splitButton = document.getElementById("splitPdfButton");
  const splitInput = document.getElementById("splitPdfFile");
  const splitRange = document.getElementById("splitPageRange");
  const splitStatus = document.getElementById("splitPdfStatus");

  function showToolStatus(element, message, isError = false) {
    if (!element) return;
    element.textContent = message;
    element.style.color = isError ? "#b42318" : "#166534";
  }

  function downloadPdfBytes(bytes, filename) {
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function getPdfLibrary() {
    if (!window.PDFLib || !window.PDFLib.PDFDocument) {
      throw new Error(
        "PDF library did not load. Check the PDF-lib script in index.html and refresh."
      );
    }
    return window.PDFLib.PDFDocument;
  }

  // MERGE PDF FILES
  if (mergeButton && mergeInput && mergeStatus) {
    mergeButton.addEventListener("click", async () => {
      const files = Array.from(mergeInput.files || []);
if (!(await canUseFreeTool())) return;
      if (files.length < 2) {
        showToolStatus(
          mergeStatus,
          "Please select at least two PDF files.",
          true
        );
        return;
      }

      mergeButton.disabled = true;
      showToolStatus(mergeStatus, "Merging PDF files... Please wait.");

      try {
        const PDFDocument = getPdfLibrary();
        const mergedPdf = await PDFDocument.create();

        for (const file of files) {
          if (!file.name.toLowerCase().endsWith(".pdf")) {
            throw new Error("Please select PDF files only.");
          }

          showToolStatus(mergeStatus, `Adding ${file.name}...`);

          const bytes = await file.arrayBuffer();
          const sourcePdf = await PDFDocument.load(bytes);
          const pages = await mergedPdf.copyPages(
            sourcePdf,
            sourcePdf.getPageIndices()
          );

          pages.forEach(page => mergedPdf.addPage(page));
        }

        const mergedBytes = await mergedPdf.save();
        downloadPdfBytes(mergedBytes, "merged-document.pdf");

      recordFreeToolUse();

showToolStatus(
  mergeStatus,
  `Success! ${files.length} PDFs were merged and downloaded.`
);
      } catch (error) {
        console.error("PDF merge error:", error);
        showToolStatus(
          mergeStatus,
          error.message || "Unable to merge these PDF files.",
          true
        );
      } finally {
        mergeButton.disabled = false;
      }
    });
  }

  // SPLIT PDF / EXTRACT SELECTED PAGES
  if (splitButton && splitInput && splitRange && splitStatus) {
    splitButton.addEventListener("click", async () => {
      const file = splitInput.files && splitInput.files[0];
      const rangeText = splitRange.value.trim();

      if (!file) {
        showToolStatus(splitStatus, "Please select a PDF file.", true);
        return;
      }
if (!(await canUseFreeTool())) return;
      if (!rangeText) {
        showToolStatus(
          splitStatus,
          "Enter page numbers, for example 1-3 or 1,3,5.",
          true
        );
        return;
      }

      splitButton.disabled = true;
      showToolStatus(splitStatus, "Reading PDF pages... Please wait.");

      try {
        if (!file.name.toLowerCase().endsWith(".pdf")) {
          throw new Error("Please select a PDF file.");
        }

        const PDFDocument = getPdfLibrary();
        const sourcePdf = await PDFDocument.load(
          await file.arrayBuffer()
        );
        const totalPages = sourcePdf.getPageCount();
        const selectedPages = new Set();

        // Accept formats such as 1-3, 1,3,5, or 1-2,5
        const parts = rangeText.split(",");

        for (const part of parts) {
          const item = part.trim();

          if (!item) {
            throw new Error("Check the page numbers you entered.");
          }

          const match = item.match(/^(\d+)\s*(?:-\s*(\d+))?$/);

          if (!match) {
            throw new Error(
              "Use a page range like 1-3 or page numbers like 1,3,5."
            );
          }

          const start = Number(match[1]);
          const end = match[2] ? Number(match[2]) : start;

          if (
            start < 1 ||
            end < start ||
            end > totalPages
          ) {
            throw new Error(
              `This PDF has ${totalPages} pages. Enter a valid page range.`
            );
          }

          for (let page = start; page <= end; page++) {
            selectedPages.add(page - 1);
          }
        }

        const pageIndices = Array.from(selectedPages).sort(
          (a, b) => a - b
        );

        const extractedPdf = await PDFDocument.create();
        const copiedPages = await extractedPdf.copyPages(
          sourcePdf,
          pageIndices
        );

        copiedPages.forEach(page => extractedPdf.addPage(page));

        const outputBytes = await extractedPdf.save();
        downloadPdfBytes(outputBytes, "extracted-pages.pdf");

      recordFreeToolUse();

showToolStatus(
  splitStatus,
  `Success! ${pageIndices.length} page(s) extracted and downloaded.`
);
      } catch (error) {
        console.error("PDF split error:", error);
        showToolStatus(
          splitStatus,
          error.message || "Unable to extract PDF pages.",
          true
        );
      } finally {
        splitButton.disabled = false;
      }
    });
  }
})();

// Check whether the customer is already logged in
document.addEventListener('DOMContentLoaded', async function () {
    const accountLink = document.querySelector(
        '.nav-links a[href="account.html"]'
    );

    if (!accountLink) return;

    try {
const response = await fetch('https://smart-document-hub-w9j5.onrender.com/api/me', {
              method: 'GET',
            credentials: 'include'
        });

        const result = await response.json();

        if (response.ok && result.authenticated) {
            accountLink.textContent = 'My Account';
        } else {
            accountLink.textContent = 'Login / Register';
        }
    } catch (error) {
        console.error('Unable to check login status:', error);
    }
});

/* ===== MORE CONVERSION TOOLS ===== */

(() => {
    const typeSelect = document.getElementById('conversionType');
    const fileInput = document.getElementById('conversionFile');
    const convertBtn = document.getElementById('runConversionButton');
    const status = document.getElementById('conversionStatus');

    if (!typeSelect || !fileInput || !convertBtn || !status) return;

    // Update accepted file type when conversion changes
    function updateFileType() {
        const type = typeSelect.value;

        if (type === 'pdf-to-word') {
            fileInput.accept = '.pdf,application/pdf';
        } else if (type === 'word-to-pdf') {
            fileInput.accept = '.docx';
        } else {
            fileInput.accept = '';
        }

        fileInput.value = '';
        status.textContent = '';
    }

    typeSelect.addEventListener('change', updateFileType);
    updateFileType();

    convertBtn.addEventListener('click', async () => {
        const file = fileInput.files[0];

        if (!file) {
            status.textContent = 'Please select a file first.';
            return;
        }

        if (!(await canUseFreeTool())) return;

        const type = typeSelect.value;
        const name = file.name.toLowerCase();

        convertBtn.disabled = true;
        status.textContent = 'Converting... Please wait.';

        try {
            let extractedText = '';

            // PDF TO WORD
            if (type === 'pdf-to-word') {
                if (!name.endsWith('.pdf')) {
                    throw new Error('Please select a PDF file.');
                }

                if (!window.pdfjsLib || !window.docx) {
                    throw new Error('PDF or Word library did not load. Refresh the page.');
                }

                const pdf = await pdfjsLib.getDocument({
                    data: new Uint8Array(await file.arrayBuffer())
                }).promise;

                const pages = [];

                for (let i = 1; i <= pdf.numPages; i++) {
                    status.textContent = `Reading PDF page ${i} of ${pdf.numPages}...`;

                    const page = await pdf.getPage(i);
                    const content = await page.getTextContent();

                    pages.push(content.items.map(item => item.str).join(' '));
                }

                extractedText = pages.join('\n\n');

                if (!extractedText.trim()) {
                    throw new Error('No readable text found in this PDF.');
                }

                const paragraphs = extractedText.split(/\r?\n/).map(line =>
                    new window.docx.Paragraph({
                        children: [
                            new window.docx.TextRun({ text: line || ' ' })
                        ]
                    })
                );

                const wordDocument = new window.docx.Document({
                    sections: [{
                        children: paragraphs
                    }]
                });

                const blob = await window.docx.Packer.toBlob(wordDocument);

                downloadBlob(blob, file.name.replace(/\.pdf$/i, '') + '.docx');
            }

            // WORD TO PDF
            else if (type === 'word-to-pdf') {
                if (!name.endsWith('.docx')) {
                    throw new Error('Please select a DOCX Word file.');
                }

                if (!window.mammoth || !window.jspdf) {
                    throw new Error('Word or PDF library did not load. Refresh the page.');
                }

                const result = await window.mammoth.extractRawText({
                    arrayBuffer: await file.arrayBuffer()
                });

                extractedText = result.value;

                if (!extractedText.trim()) {
                    throw new Error('No readable text found in this Word document.');
                }

                const { jsPDF } = window.jspdf;
                const pdf = new jsPDF();

                const lines = pdf.splitTextToSize(extractedText, 180);
                const pageHeight = pdf.internal.pageSize.getHeight();

                let y = 20;

                for (const line of lines) {
                    if (y > pageHeight - 15) {
                        pdf.addPage();
                        y = 20;
                    }

                    pdf.text(line, 15, y);
                    y += 7;
                }

                pdf.save(file.name.replace(/\.docx$/i, '') + '.pdf');
            }

          // IMAGE TO PDF
else if (type === 'image-to-pdf') {
    if (!window.jspdf) {
        throw new Error('PDF library did not load. Please refresh the page.');
    }

    const allowedTypes = ['image/jpeg', 'image/png'];

    if (!allowedTypes.includes(file.type)) {
        throw new Error('Please select a JPG or PNG image.');
    }

    const { jsPDF } = window.jspdf;

    const imageData = await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Unable to read image.'));

        reader.readAsDataURL(file);
    });

    const image = new Image();

    await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('Unable to load image.'));
        image.src = imageData;
    });

    const orientation = image.width > image.height ? 'landscape' : 'portrait';

    const pdf = new jsPDF({
        orientation,
        unit: 'mm',
        format: 'a4'
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
const pageHeight = pdf.internal.pageSize.getHeight();

const scale = Math.min(
    pageWidth / image.width,
    pageHeight / image.height
);

const width = image.width * scale;
const height = image.height * scale;

const x = (pageWidth - width) / 2;
const y = (pageHeight - height) / 2;

pdf.addImage(
    imageData,
    file.type === 'image/png' ? 'PNG' : 'JPEG',
    x,
    y,
    width,
    height
);

pdf.save(file.name.replace(/\.[^.]+$/, '') + '.pdf');
}

// PDF TO IMAGE
else if (type === 'pdf-to-image') {
    if (!window.pdfjsLib) {
        throw new Error('PDF library did not load. Please refresh the page.');
    }

    const pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(await file.arrayBuffer())
    }).promise;

    const imagePages = [];

    for (let i = 1; i <= pdf.numPages; i++) {
        status.textContent = `Converting PDF page ${i} of ${pdf.numPages}...`;

        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2 });

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        await page.render({
            canvasContext: context,
            viewport: viewport
        }).promise;

        const imageData = canvas.toDataURL('image/png');

        imagePages.push({
            name: `page-${i}.png`,
            data: imageData
        });
    }

    // Download each converted page as a PNG
    for (const image of imagePages) {
        const link = document.createElement('a');
        link.href = image.data;
        link.download = image.name;
        document.body.appendChild(link);
        link.click();
        link.remove();

        await new Promise(resolve => setTimeout(resolve, 300));
    }
}
            recordFreeToolUse();
            status.textContent = 'Success! Your converted file has been downloaded.';

        } catch (error) {
            console.error('Conversion error:', error);
            status.textContent = error.message || 'Conversion failed.';
        } finally {
            convertBtn.disabled = false;
        }
    });
})();
