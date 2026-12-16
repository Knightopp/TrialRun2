import React, { useRef, useState } from 'react';
import { FiUploadCloud, FiTrash2, FiImage } from 'react-icons/fi';
import { uploadAdminMediaFile } from '../utils/mediaStore';

/**
 * Drag-and-drop image uploader backed by Supabase Storage (fest-media).
 * Can upload single files (event banners / rules pages) or multiple files (gallery).
 */
export default function AdminImageDropzone({
  label,
  hint = 'Drag & drop image from your PC or click to browse (PNG, JPG, WEBP up to 8MB)',
  folder = 'gallery',
  value = '',
  onChange,
  onUploadedFiles,
  multiple = false,
  allowUrlInput = true,
  previewAspect = '16 / 9'
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const processFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f && f.size > 0);
    if (files.length === 0) return;

    setErrorMsg('');
    setIsUploading(true);
    try {
      const targetFiles = multiple ? files : [files[0]];
      const results = [];
      for (const file of targetFiles) {
        const publicUrl = await uploadAdminMediaFile(file, folder);
        results.push({ url: publicUrl, fileName: file.name });
      }
      if (!multiple && results[0] && onChange) {
        onChange(results[0].url);
      }
      if (onUploadedFiles) {
        await onUploadedFiles(results);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Upload failed. Verify admin sign-in and image format.');
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
      {label && (
        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#e4e4e7', letterSpacing: '0.02em' }}>
          {label}
        </label>
      )}

      <div
        role="button"
        tabIndex={0}
        onClick={() => !isUploading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!isDragging) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
          if (!isUploading) processFiles(e.dataTransfer?.files);
        }}
        style={{
          border: `1.5px dashed ${isDragging ? '#38bdf8' : 'rgba(255, 255, 255, 0.22)'}`,
          borderRadius: '10px',
          padding: '1rem',
          textAlign: 'center',
          background: isDragging ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 255, 255, 0.025)',
          cursor: isUploading ? 'wait' : 'pointer',
          transition: 'all 0.18s ease',
          outline: 'none'
        }}
      >
        <input
          ref={inputRef}
          type="file"
          multiple={multiple}
          accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/svg+xml"
          onChange={(e) => processFiles(e.target.files)}
          style={{ display: 'none' }}
        />
        <FiUploadCloud size={22} color={isDragging ? '#38bdf8' : '#a1a1aa'} style={{ marginBottom: '0.35rem' }} />
        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#f4f4f5' }}>
          {isUploading
            ? 'Uploading to Supabase Storage...'
            : multiple
              ? 'Drag & Drop Photos Here (or Click to Browse)'
              : 'Drag & Drop Image Here (or Click to Browse)'}
        </div>
        <div style={{ fontSize: '0.72rem', color: '#71717a', marginTop: '0.2rem' }}>{hint}</div>
      </div>

      {allowUrlInput && !multiple && (
        <input
          type="url"
          value={value || ''}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder="Or paste an image URL directly (https://...)"
          className="admin-form-control"
          style={{ fontSize: '0.8rem' }}
        />
      )}

      {errorMsg && (
        <div style={{ fontSize: '0.76rem', color: '#f87171' }}>{errorMsg}</div>
      )}

      {!multiple && value && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.55rem',
            background: '#09090b',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.1)'
          }}
        >
          <div
            style={{
              width: '84px',
              aspectRatio: previewAspect,
              borderRadius: '6px',
              overflow: 'hidden',
              background: '#18181b',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <img src={value} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', color: '#4ade80', fontWeight: 600 }}>
              <FiImage size={13} /> Active Image Set
            </div>
            <div style={{ fontSize: '0.7rem', color: '#71717a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {value}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChange?.('')}
            className="admin-btn admin-btn-danger admin-btn-sm"
            style={{ padding: '0.35rem 0.55rem' }}
            title="Clear Image"
          >
            <FiTrash2 size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
