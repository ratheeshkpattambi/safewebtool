// Common file upload utility for all tools
// 
// Usage:
// initFileUpload({
//   dropZoneId: 'dropZone',           // ID of the drop zone element
//   fileInputId: 'fileInput',         // ID of the file input element
//   acceptTypes: 'video/*',           // Optional. Default: '*/*'
//   onFileSelected: (file) => {...},  // Callback when file is selected
//   hideDropZoneOnSelect: true        // Optional. Default: true
//   onFilesSelected: (files) => {...} // Optional. Accept several files at once, as an
//                                     // array. The tool validates them itself, and the
//                                     // drop zone stays visible so more can be added.
// });

export function initFileUpload(options) {
  const {
    dropZoneId,
    fileInputId,
    acceptTypes = '*/*',
    onFileSelected,
    onFilesSelected,
    hideDropZoneOnSelect = true
  } = options;

  // Get elements
  const dropZone = document.getElementById(dropZoneId);
  const fileInput = document.getElementById(fileInputId);
  
  if (!dropZone || !fileInput) {
    console.error(`Could not find elements: dropZone=${!!dropZone}, fileInput=${!!fileInput}`);
    return () => {};
  }
  
  // Set accept attribute
  if (acceptTypes) {
    fileInput.accept = acceptTypes;
  }
  
  const multiple = typeof onFilesSelected === 'function';
  if (multiple) fileInput.multiple = true;

  // Handle file selection
  function handleFile(file) {
    if (!file) return;
    
    // Check file type if acceptTypes specified
    if (acceptTypes !== '*/*' && !file.type.match(new RegExp(acceptTypes.replace('*/', '').replace(/,/g, '|')))) {
      console.error(`File type ${file.type} not accepted`);
      return;
    }
    
    // Hide drop zone if needed
    if (hideDropZoneOnSelect) {
      dropZone.style.display = 'none';
    }
    
    // Call callback
    if (typeof onFileSelected === 'function') {
      onFileSelected(file);
    }
  }
  
  // Drag and drop handlers
  function handleDragOver(e) {
    e.preventDefault();
    dropZone.classList.add('dragover');
  }
  
  function handleDragLeave() {
    dropZone.classList.remove('dragover');
  }
  
  function handleDrop(e) {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (multiple) {
      const files = Array.from(e.dataTransfer.files);
      if (files.length) onFilesSelected(files);
      return;
    }
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }
  
  // Click handler for select button
  function handleSelectClick(e) {
    const selectBtn = e.target.closest('.file-select-btn');
    if (!selectBtn || !dropZone.contains(selectBtn)) return;
    e.stopPropagation();

    const currentFileInput = document.getElementById(fileInputId);
    if (currentFileInput) {
      currentFileInput.click();
    }
  }
  
  // Change handler for file input
  function handleFileInputChange(e) {
    const target = e.target;
    if (!target || target.id !== fileInputId) return;
    if (multiple) {
      const files = Array.from(target.files);
      target.value = ''; // so the same file can be added again after removing it
      if (files.length) onFilesSelected(files);
      return;
    }
    const file = e.target.files[0];
    if (file) handleFile(file);
  }
  
  // Add event listeners
  dropZone.addEventListener('dragover', handleDragOver);
  dropZone.addEventListener('dragleave', handleDragLeave);
  dropZone.addEventListener('drop', handleDrop);
  
  // Delegated handlers survive tools that replace dropZone innerHTML after setup.
  dropZone.addEventListener('click', handleSelectClick);
  dropZone.addEventListener('change', handleFileInputChange);
  
  // Return cleanup function
  return function cleanup() {
    dropZone.removeEventListener('dragover', handleDragOver);
    dropZone.removeEventListener('dragleave', handleDragLeave);
    dropZone.removeEventListener('drop', handleDrop);
    
    dropZone.removeEventListener('click', handleSelectClick);
    dropZone.removeEventListener('change', handleFileInputChange);
  };
}
