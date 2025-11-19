// File system utilities for PDF files (Browser-compatible using IndexedDB)

const DB_NAME = 'PDFStorageDB';
const DB_VERSION = 1;
const STORE_NAME = 'pdfs';

// Initialize IndexedDB
const initDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('filename', 'filename', { unique: false });
      }
    };
  });
};

// Get database connection
const getDB = async () => {
  try {
    return await initDB();
  } catch (error) {
    console.error('Error initializing IndexedDB:', error);
    throw error;
  }
};

// Save PDF to IndexedDB
export const savePDFToFileSystem = async (file, documentId) => {
  try {
    console.log('Saving PDF to IndexedDB with documentId:', documentId);
    
    if (!documentId) {
      throw new Error('Document ID is required');
    }

    const db = await getDB();
    
    // Convert file to ArrayBuffer first
    const arrayBuffer = await file.arrayBuffer();
    
    const pdfData = {
      id: documentId,
      filename: file.name,
      size: file.size,
      type: file.type,
      data: arrayBuffer,
      uploadDate: new Date().toISOString()
    };

    // Create transaction and store inside the promise
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      
      const request = store.put(pdfData);
      
      request.onsuccess = () => {
        console.log('PDF saved to IndexedDB:', file.name, 'with ID:', documentId);
        resolve(pdfData);
      };
      
      request.onerror = () => {
        console.error('Error saving PDF to IndexedDB:', request.error);
        reject(request.error);
      };
      
      // Handle transaction completion
      transaction.oncomplete = () => {
        console.log('Transaction completed successfully');
      };
      
      transaction.onerror = () => {
        console.error('Transaction failed:', transaction.error);
        reject(transaction.error);
      };
    });

  } catch (error) {
    console.error('Error in savePDFToFileSystem:', error);
    throw error;
  }
};

// Get PDF from IndexedDB
export const getPDFFromFileSystem = async (documentId) => {
  try {
    const db = await getDB();
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);

    return new Promise((resolve, reject) => {
      const request = store.get(documentId);
      
      request.onsuccess = () => {
        resolve(request.result || null);
      };
      
      request.onerror = () => {
        console.error('Error reading PDF from IndexedDB:', request.error);
        reject(request.error);
      };
    });

  } catch (error) {
    console.error('Error reading PDF from IndexedDB:', error);
    return null;
  }
};

// Get PDF by filename
export const getPDFByFilename = async (filename) => {
  try {
    const db = await getDB();
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('filename');

    return new Promise((resolve, reject) => {
      const request = index.get(filename);
      
      request.onsuccess = () => {
        resolve(request.result || null);
      };
      
      request.onerror = () => {
        console.error('Error reading PDF by filename from IndexedDB:', request.error);
        reject(request.error);
      };
    });

  } catch (error) {
    console.error('Error reading PDF by filename from IndexedDB:', error);
    return null;
  }
};

// Get all PDFs from IndexedDB
export const getAllPDFsFromFileSystem = async () => {
  try {
    const db = await getDB();
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);

    return new Promise((resolve, reject) => {
      const request = store.getAll();
      
      request.onsuccess = () => {
        resolve(request.result || []);
      };
      
      request.onerror = () => {
        console.error('Error reading all PDFs from IndexedDB:', request.error);
        reject(request.error);
      };
    });

  } catch (error) {
    console.error('Error reading all PDFs from IndexedDB:', error);
    return [];
  }
};

// Delete PDF from IndexedDB
export const deletePDFFromFileSystem = async (documentId) => {
  try {
    const db = await getDB();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    return new Promise((resolve, reject) => {
      const request = store.delete(documentId);
      
      request.onsuccess = () => {
        console.log('PDF deleted from IndexedDB:', documentId);
        resolve(true);
      };
      
      request.onerror = () => {
        console.error('Error deleting PDF from IndexedDB:', request.error);
        reject(request.error);
      };
    });

  } catch (error) {
    console.error('Error deleting PDF from IndexedDB:', error);
    return false;
  }
};

// Clear all PDFs from IndexedDB
export const clearAllPDFsFromFileSystem = async () => {
  try {
    const db = await getDB();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    return new Promise((resolve, reject) => {
      const request = store.clear();
      
      request.onsuccess = () => {
        console.log('Cleared all PDFs from IndexedDB');
        resolve(true);
      };
      
      request.onerror = () => {
        console.error('Error clearing PDFs from IndexedDB:', request.error);
        reject(request.error);
      };
    });

  } catch (error) {
    console.error('Error clearing PDFs from IndexedDB:', error);
    return false;
  }
};

// Read PDF file as ArrayBuffer
export const readPDFFile = async (pdfData) => {
  try {
    if (pdfData && pdfData.data) {
      return pdfData.data; // Already an ArrayBuffer
    }
    return null;
  } catch (error) {
    console.error('Error reading PDF file:', error);
    return null;
  }
};