// Local storage utilities for PDF files

export const PDF_STORAGE_KEY = 'uploaded_pdfs';

export const savePDFToLocalStorage = (file, documentId) => {
  return new Promise((resolve, reject) => {
    console.log('savePDFToLocalStorage called with documentId:', documentId);
    
    if (!documentId) {
      reject(new Error('Document ID is required'));
      return;
    }
    
    const reader = new FileReader();
    
    reader.onload = (e) => {
      try {
        const pdfData = {
          id: documentId,
          filename: file.name,
          size: file.size,
          type: file.type,
          data: e.target.result, // Base64 encoded PDF data
          uploadDate: new Date().toISOString()
        };
        
        console.log('PDF data prepared:', pdfData);
        
        // Get existing PDFs from localStorage
        const existingPDFs = JSON.parse(localStorage.getItem(PDF_STORAGE_KEY) || '[]');
        
        // Add new PDF
        existingPDFs.push(pdfData);
        
        // Save back to localStorage
        localStorage.setItem(PDF_STORAGE_KEY, JSON.stringify(existingPDFs));
        
        resolve(pdfData);
      } catch (error) {
        reject(error);
      }
    };
    
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
};

export const getPDFFromLocalStorage = (documentId) => {
  try {
    const pdfs = JSON.parse(localStorage.getItem(PDF_STORAGE_KEY) || '[]');
    return pdfs.find(pdf => pdf.id === documentId);
  } catch (error) {
    console.error('Error reading PDF from localStorage:', error);
    return null;
  }
};

export const getPDFByFilename = (filename) => {
  try {
    const pdfs = JSON.parse(localStorage.getItem(PDF_STORAGE_KEY) || '[]');
    return pdfs.find(pdf => pdf.filename === filename);
  } catch (error) {
    console.error('Error reading PDF by filename from localStorage:', error);
    return null;
  }
};

export const getAllPDFsFromLocalStorage = () => {
  try {
    return JSON.parse(localStorage.getItem(PDF_STORAGE_KEY) || '[]');
  } catch (error) {
    console.error('Error reading PDFs from localStorage:', error);
    return [];
  }
};

export const deletePDFFromLocalStorage = (documentId) => {
  try {
    const pdfs = JSON.parse(localStorage.getItem(PDF_STORAGE_KEY) || '[]');
    const filteredPDFs = pdfs.filter(pdf => pdf.id !== documentId);
    localStorage.setItem(PDF_STORAGE_KEY, JSON.stringify(filteredPDFs));
    return true;
  } catch (error) {
    console.error('Error deleting PDF from localStorage:', error);
    return false;
  }
};

export const clearAllPDFsFromLocalStorage = () => {
  try {
    localStorage.removeItem(PDF_STORAGE_KEY);
    return true;
  } catch (error) {
    console.error('Error clearing PDFs from localStorage:', error);
    return false;
  }
};
