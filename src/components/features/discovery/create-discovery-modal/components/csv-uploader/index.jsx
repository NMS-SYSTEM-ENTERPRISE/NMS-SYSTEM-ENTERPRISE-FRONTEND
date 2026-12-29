import { Modal } from '@/components/ui/modal';
import { Icon } from '@iconify/react';
import { useRef, useState } from 'react';
import styles from './styles.module.css';

/** What the server found in the file; a file saved earlier has no counts */
const describeFile = ({ ipCount, invalidRows }) => {
  if (ipCount === undefined) return 'Saved file';
  const addresses = `${ipCount} valid address${ipCount === 1 ? '' : 'es'}`;
  if (!invalidRows) return addresses;
  return `${addresses}, ${invalidRows} row${invalidRows === 1 ? '' : 's'} without a valid address (left out)`;
};

export const CsvUploader = ({ file, isUploading, onFileChange, error }) => {
  const fileInputRef = useRef(null);
  const previewFile = file?.file; // only a file chosen now, not one saved earlier
  const [showPreview, setShowPreview] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [previewHeaders, setPreviewHeaders] = useState([]);

  const handleFile = (chosenFile) => {
    if (chosenFile && !isUploading) onFileChange(chosenFile);
  };

  const handlePreview = () => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const lines = text.split('\n').filter((line) => line.trim());
      if (lines.length > 0) {
        const headers = lines[0].split(',').map((h) => h.trim());
        const data = lines
          .slice(1, 11)
          .map((line) => line.split(',').map((c) => c.trim())); // Preview first 10 rows
        setPreviewHeaders(headers);
        setPreviewData(data);
        setShowPreview(true);
      }
    };
    reader.readAsText(previewFile);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    handleFile(e.dataTransfer.files[0]);
  };

  return (
    <div className={styles.formGroup}>
      <label>CSV File *</label>
      <div
        className={`${styles.csvDropzone} ${error ? styles.hasError : ''}`}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          type="file"
          accept=".csv"
          ref={fileInputRef}
          style={{ display: 'none' }}
          onChange={(e) => {
            handleFile(e.target.files[0]);
            e.target.value = ''; // the same file can be chosen again after a correction
          }}
        />

        {isUploading && (
          <div className={styles.csvPlaceholder}>
            <p>Checking the file...</p>
          </div>
        )}
        {!isUploading && file && (
          <div className={styles.csvPreview}>
            <Icon
              icon="mdi:file-delimited-outline"
              width={32}
              height={32}
              className={styles.csvIcon}
            />
            <div className={styles.csvDetails}>
              <span className={styles.csvName}>{file.name}</span>
              <span className={styles.csvSize}>
                {describeFile(file)}
              </span>
            </div>
            <div className={styles.csvActions}>
              {previewFile && (
                <button
                  type="button"
                  className={styles.csvPreviewBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePreview();
                  }}
                  title="Preview CSV"
                >
                  <Icon icon="mdi:eye" width={18} height={18} />
                </button>
              )}
              <button
                type="button"
                className={styles.csvChangeBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                Change
              </button>
            </div>
          </div>
        )}
        {!isUploading && !file && (
          <div className={styles.csvPlaceholder}>
            <Icon icon="mdi:cloud-upload-outline" width={32} height={32} />
            <p>Click or drag and drop to upload CSV</p>
            <span className={styles.helpText}>
              Only .csv files are supported
            </span>
          </div>
        )}
      </div>
      {error && <span className={styles.errorText}>{error}</span>}

      {showPreview && (
        <Modal
          isOpen
          onClose={() => setShowPreview(false)}
          className={styles.previewModal}
        >
          <div className={styles.previewModalHeader}>
            <h3 className={styles.previewModalTitle}>
              CSV Preview ({file?.name})
            </h3>
            <button
              className={styles.previewModalClose}
              onClick={() => setShowPreview(false)}
            >
              <Icon icon="mdi:close" width={20} height={20} />
            </button>
          </div>
          <div className={styles.previewModalContent}>
            {previewHeaders.length > 0 ? (
              <div className={styles.previewTableWrapper}>
                <table className={styles.previewTable}>
                  <thead>
                    <tr>
                      {previewHeaders.map((header, idx) => (
                        <th key={idx}>{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewData.map((row, rowIdx) => (
                      <tr key={rowIdx}>
                        {row.map((cell, colIdx) => (
                          <td key={colIdx}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className={styles.previewEmpty}>
                No data could be parsed.
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};
