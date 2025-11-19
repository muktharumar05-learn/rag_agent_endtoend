import React, { useState } from 'react';
import { Button, Upload, message, Typography, Spin, Progress, Dropdown, Modal, Checkbox } from 'antd';
import { PlusOutlined, FilePdfOutlined, UploadOutlined, MoreOutlined, DeleteOutlined } from '@ant-design/icons';
import { useQuery, useMutation } from '@tanstack/react-query';
import { documentsAPI, uploadAPI } from '../services/api';
import { savePDFToFileSystem, deletePDFFromFileSystem, getAllPDFsFromFileSystem } from '../utils/fileSystem';

const { Title } = Typography;

const FileUploadSection = ({ onFileSelect, selectedFiles }) => {
  const [, setUploadProgress] = useState(0);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [fileToDelete, setFileToDelete] = useState(null);
  const [selectedFileIds, setSelectedFileIds] = useState(new Set());

  const { 
    data: documentsData, 
    isLoading, 
    error, 
    refetch 
  } = useQuery({
    queryKey: ['documents'],
    queryFn: documentsAPI.getDocuments,
    retry: 2,
  });


  const uploadMutation = useMutation({
    // mutationFn: uploadAPI.uploadFile,
    mutationFn: async (file) => {
      let apiResponse = null;
      let documentId = null;
      
      try {
        // Try to upload to API first
        apiResponse = await uploadAPI.uploadFile(file);
        
        // API doesn't return document ID, so we generate one
        documentId = `api_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      } catch (apiError) {
        // API upload failed, using local storage only
        // Generate a local document ID if API fails
        documentId = `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      }
      
      // Ensure we have a document ID
      if (!documentId) {
        documentId = `fallback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        // No document ID available, using fallback ID
      }
      
      try {
        await savePDFToFileSystem(file, documentId);
        
        // Verify the PDF was stored
        const { getPDFFromFileSystem } = await import('../utils/fileSystem');
        const storedPDF = await getPDFFromFileSystem(documentId);
        // Verification - stored PDF
      } catch (filesystemError) {
        // Failed to store PDF to filesystem
        throw new Error('Failed to store PDF to filesystem');
      }
      
      // Return the response (API response if successful, or local response)
      return apiResponse || {
        document_id: documentId,
        chunks_created: 0,
        message: 'Stored locally (API disabled)'
      };
    },
    onSuccess: (response) => {
      if (response.chunks_created > 0) {
        message.success(`Upload successful! ${response.chunks_created} chunks created.`);
      } else {
        message.warning('PDF stored to filesystem (API unavailable)');
      }
      setUploadProgress(100);
      setTimeout(() => {
        refetch();
        setUploadProgress(0);
      }, 1000);
    },
    onError: (error) => {
      message.error(`Upload failed: ${error.message}`);
      setUploadProgress(0);
    },
  });

  const handleFileUpload = (info) => {
    const { file } = info;
    
    if (file.type !== 'application/pdf') {
      message.error('Only PDF files are allowed!');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      message.error('File size must be less than 10MB!');
      return;
    }
    setUploadProgress(10);
    uploadMutation.mutate(file);
  };

  const handleFileClick = (document, e) => {
    // Check if Ctrl/Cmd key is pressed for multi-selection
    const isMultiSelect = e.ctrlKey || e.metaKey;
    
    if (isMultiSelect) {
      // Toggle selection for multi-select
      const newSelectedIds = new Set(selectedFileIds);
      if (newSelectedIds.has(document.document_id)) {
        newSelectedIds.delete(document.document_id);
      } else {
        newSelectedIds.add(document.document_id);
      }
      setSelectedFileIds(newSelectedIds);
      
      // Convert Set to Array and call onFileSelect with all selected files
      const selectedDocuments = documentsData.documents.filter(doc => 
        newSelectedIds.has(doc.document_id)
      );
      onFileSelect(selectedDocuments);
    } else {
      // Single selection - clear previous selections and select only this one
      const newSelectedIds = new Set([document.document_id]);
      setSelectedFileIds(newSelectedIds);
      onFileSelect([document]);
    }
  };

  const handleCheckboxChange = (document, checked) => {
    const newSelectedIds = new Set(selectedFileIds);
    
    if (checked) {
      newSelectedIds.add(document.document_id);
    } else {
      newSelectedIds.delete(document.document_id);
    }
    
    setSelectedFileIds(newSelectedIds);
    
    // Convert Set to Array and call onFileSelect with all selected files
    const selectedDocuments = documentsData.documents.filter(doc => 
      newSelectedIds.has(doc.document_id)
    );
    onFileSelect(selectedDocuments);
  };

  const handleSelectAllChange = (checked) => {
    if (checked) {
      // Select all files
      const allDocumentIds = new Set(documentsData?.documents?.map(doc => doc.document_id) || []);
      setSelectedFileIds(allDocumentIds);
      onFileSelect(documentsData?.documents || []);
    } else {
      // Deselect all files
      setSelectedFileIds(new Set());
      onFileSelect([]);
    }
  };

  // Check if all files are selected
  const allFilesSelected = documentsData?.documents?.length > 0 && 
    documentsData.documents.every(doc => selectedFileIds.has(doc.document_id));
  
  // Check if some files are selected (for indeterminate state)
  const someFilesSelected = selectedFileIds.size > 0 && !allFilesSelected;

  const handleDeleteClick = (document) => {
    setFileToDelete(document);
    setDeleteModalVisible(true);
  };

  const handleDeleteConfirm = async () => {
    if (fileToDelete) {
      try {
        // Try to delete from API first
        try {
          await documentsAPI.deleteDocument(fileToDelete.document_id);
          // File deleted from API successfully
        } catch (apiError) {
          // API delete failed, continuing with local cleanup
        }
        
               // Always delete from filesystem
               const filesystemDeleted = deletePDFFromFileSystem(fileToDelete.document_id);
               
               if (filesystemDeleted) {
                 message.success(`File "${fileToDelete.filename}" deleted successfully!`);
               } else {
                 message.warning(`File "${fileToDelete.filename}" removed from filesystem`);
               }
        
        setDeleteModalVisible(false);
        setFileToDelete(null);
        refetch(); // Refresh the file list
      } catch (error) {
        message.error(`Failed to delete file: ${error.message}`);
      }
    }
  };

  const handleDeleteCancel = () => {
    setDeleteModalVisible(false);
    setFileToDelete(null);
  };

  const uploadProps = {
    accept: '.pdf',
    beforeUpload: () => false,
    onChange: handleFileUpload,
    showUploadList: false,
  };

  return (
    <>
      <div className="upload-header">
        <Title level={4} style={{ margin: 0, color: '#262626' }}>
          Documents
        </Title>
        <div style={{ display: 'flex', justifyContent: 'flex-end'  }}>
          
          <Upload {...uploadProps}>
            <Button 
              className="upload-button"
              icon={uploadMutation.isPending ? <UploadOutlined /> : <PlusOutlined />}
              size="small"
              loading={uploadMutation.isPending}
              disabled={uploadMutation.isPending}
            >
              {uploadMutation.isPending ? 'Uploading...' : 'Add'}
            </Button>
          </Upload>
        </div>
      </div>
      

      {/* Select All checkbox */}
      {documentsData?.documents && documentsData.documents.length > 0 && (
        <div style={{ 
          padding: '12px 0', 
          borderBottom: '1px solid #e0e0e0',
          marginBottom: '12px'
        }}>
          <Checkbox
            checked={allFilesSelected}
            indeterminate={someFilesSelected}
            onChange={(e) => handleSelectAllChange(e.target.checked)}
            style={{ color: '#333333' }}
          >
            Select All ({documentsData.documents.length} files)
          </Checkbox>
        </div>
      )}

      <div className="file-list">
        {isLoading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '20px' }}>
            <Spin size="small" />
          </div>
        ) : error ? (
          <div className="empty-file-state" style={{ color: '#ff4d4f' }}>
            Error loading documents: {error.message}
          </div>
        ) : !documentsData?.documents || documentsData.documents.length === 0 ? (
          <div className="empty-file-state">
            No documents available
          </div>
        ) : (
          documentsData.documents.map((document) => {
            const menuItems = [
              {
                key: 'delete',
                label: 'Remove file',
                icon: <DeleteOutlined />,
                onClick: () => handleDeleteClick(document),
                danger: true,
              },
            ];

            return (
              <div
                key={document.document_id}
                className={`file-item ${selectedFileIds.has(document.document_id) ? 'selected' : ''}`}
                onClick={(e) => handleFileClick(document, e)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                  <Checkbox
                    checked={selectedFileIds.has(document.document_id)}
                    onChange={(e) => {
                      e.stopPropagation();
                      handleCheckboxChange(document, e.target.checked);
                    }}
                    style={{ marginRight: '8px' }}
                  />
                  <FilePdfOutlined style={{ color: '#E4405F', fontSize: '16px' }} />
                  <div style={{ flex: 1 }}>
                    <div className="file-name">{document.filename}</div>
                    <div className="file-size">{document.chunks} chunks</div>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <Dropdown
                      menu={{ items: menuItems }}
                      trigger={['click']}
                      placement="bottomRight"
                      overlayStyle={{ zIndex: 1050 }}
                    >
                      <Button
                        type="text"
                        icon={<MoreOutlined />}
                        size="small"
                        style={{ 
                          color: '#666666',
                          padding: '4px',
                          minWidth: 'auto',
                          height: 'auto'
                        }}
                      />
                    </Dropdown>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <Modal
        title={`Delete ${fileToDelete?.filename || 'file'}`}
        open={deleteModalVisible}
        onOk={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        okText="Delete"
        cancelText="Cancel"
        okButtonProps={{ danger: true }}
        centered
      >
        <p>Are you sure you want to delete this file?</p>
      </Modal>
    </>
  );
};

export default FileUploadSection;
