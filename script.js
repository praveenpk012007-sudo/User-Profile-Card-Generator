// ===== API BASE URL =====
const API_BASE = '';

// ===== STATE =====
let allProfiles = [];
let deleteTargetId = null;
let isEditing = false;
let uploadedImageUrl = '';

// ===== DOM ELEMENTS =====
const profileForm = document.getElementById('profile-form');
const profilesGrid = document.getElementById('profiles-grid');
const emptyState = document.getElementById('empty-state');
const searchInput = document.getElementById('search-input');
const profileCount = document.getElementById('profile-count');
const formTitle = document.getElementById('form-title');
const submitBtn = document.getElementById('submit-btn');
const cancelBtn = document.getElementById('cancel-btn');
const deleteModal = document.getElementById('delete-modal');
const bioTextarea = document.getElementById('bio');
const bioCount = document.getElementById('bio-count');
const imagePreview = document.getElementById('image-preview');
const imagePreviewContainer = document.getElementById('image-preview-container');
const imageFileInput = document.getElementById('image_file');

// ===== INITIALIZE =====
document.addEventListener('DOMContentLoaded', () => {
    fetchProfiles();
    setupEventListeners();
});

function setupEventListeners() {
    profileForm.addEventListener('submit', handleSubmit);
    searchInput.addEventListener('input', handleSearch);
    bioTextarea.addEventListener('input', () => {
        bioCount.textContent = bioTextarea.value.length;
    });
    imageFileInput.addEventListener('change', handleImageUpload);
    
    // Image URL preview on blur
    document.getElementById('image_url').addEventListener('blur', (e) => {
        if (e.target.value) {
            showImagePreview(e.target.value);
        }
    });
    
    // Close modal on overlay click
    deleteModal.addEventListener('click', (e) => {
        if (e.target === deleteModal) closeDeleteModal();
    });
    
    // Escape key closes modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeDeleteModal();
    });
}

// ===== API FUNCTIONS =====
async function fetchProfiles() {
    try {
        const res = await fetch(`${API_BASE}/profiles`);
        if (!res.ok) throw new Error('Failed to fetch profiles');
        allProfiles = await res.json();
        renderProfiles(allProfiles);
    } catch (err) {
        showToast('Failed to load profiles', 'error');
        console.error(err);
    }
}

async function createProfile(data) {
    const res = await fetch(`${API_BASE}/profiles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create profile');
    }
    return await res.json();
}

async function updateProfile(id, data) {
    const res = await fetch(`${API_BASE}/profiles/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update profile');
    }
    return await res.json();
}

async function deleteProfile(id) {
    const res = await fetch(`${API_BASE}/profiles/${id}`, {
        method: 'DELETE'
    });
    if (!res.ok) throw new Error('Failed to delete profile');
    return await res.json();
}

async function uploadImage(file) {
    const formData = new FormData();
    formData.append('image', file);
    const res = await fetch(`${API_BASE}/upload`, {
        method: 'POST',
        body: formData
    });
    if (!res.ok) throw new Error('Failed to upload image');
    return await res.json();
}

// ===== FORM HANDLING =====
async function handleSubmit(e) {
    e.preventDefault();
    
    // Clear previous errors
    clearErrors();
    
    // Get form values
    const name = document.getElementById('name').value.trim();
    const bio = document.getElementById('bio').value.trim();
    const image_url = uploadedImageUrl || document.getElementById('image_url').value.trim();
    const email = document.getElementById('email').value.trim();
    const location = document.getElementById('location').value.trim();
    const editId = document.getElementById('edit-id').value;
    
    // Client-side validation
    let hasError = false;
    
    if (!name) {
        showError('name-error', 'Full name is required');
        hasError = true;
    } else if (name.length > 100) {
        showError('name-error', 'Name must be under 100 characters');
        hasError = true;
    }
    
    if (!bio) {
        showError('bio-error', 'Bio is required');
        hasError = true;
    } else if (bio.length > 500) {
        showError('bio-error', 'Bio must be under 500 characters');
        hasError = true;
    }
    
    if (email && !/^[^@]+@[^@]+\.[^@]+$/.test(email)) {
        showError('email-error', 'Please enter a valid email');
        hasError = true;
    }
    
    if (hasError) return;
    
    // Show loading
    setLoading(true);
    
    const data = { name, bio, image_url, email, location };
    
    try {
        if (editId) {
            // Update
            const updated = await updateProfile(editId, data);
            const idx = allProfiles.findIndex(p => p.id == editId);
            if (idx !== -1) allProfiles[idx] = updated;
            showToast('Profile updated successfully!', 'success');
            cancelEdit();
        } else {
            // Create
            const created = await createProfile(data);
            allProfiles.unshift(created);
            showToast('Profile created successfully!', 'success');
            resetForm();
        }
        renderProfiles(filterProfiles(searchInput.value));
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        setLoading(false);
    }
}

// ===== IMAGE HANDLING =====
function toggleImageInput(mode) {
    const urlGroup = document.getElementById('url-input-group');
    const uploadGroup = document.getElementById('upload-input-group');
    const toggleUrl = document.getElementById('toggle-url');
    const toggleUpload = document.getElementById('toggle-upload');
    
    if (mode === 'url') {
        urlGroup.style.display = 'block';
        uploadGroup.style.display = 'none';
        toggleUrl.classList.add('active');
        toggleUpload.classList.remove('active');
    } else {
        urlGroup.style.display = 'none';
        uploadGroup.style.display = 'block';
        toggleUrl.classList.remove('active');
        toggleUpload.classList.add('active');
    }
}

async function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    if (file.size > 5 * 1024 * 1024) {
        showToast('Image must be under 5MB', 'error');
        return;
    }
    
    try {
        // Show local preview immediately
        const reader = new FileReader();
        reader.onload = (ev) => showImagePreview(ev.target.result);
        reader.readAsDataURL(file);
        
        // Upload to server
        const result = await uploadImage(file);
        uploadedImageUrl = result.url;
        showToast('Image uploaded!', 'success');
    } catch (err) {
        showToast('Image upload failed', 'error');
    }
}

function showImagePreview(src) {
    imagePreview.src = src;
    imagePreviewContainer.style.display = 'flex';
}

function removePreview() {
    imagePreview.src = '';
    imagePreviewContainer.style.display = 'none';
    uploadedImageUrl = '';
    document.getElementById('image_url').value = '';
    imageFileInput.value = '';
}

// ===== RENDERING =====
function renderProfiles(profiles) {
    profilesGrid.innerHTML = '';
    
    if (profiles.length === 0) {
        emptyState.style.display = 'flex';
        profilesGrid.style.display = 'none';
    } else {
        emptyState.style.display = 'none';
        profilesGrid.style.display = 'grid';
    }
    
    profiles.forEach((profile, index) => {
        const card = createCardElement(profile, index);
        profilesGrid.appendChild(card);
    });
    
    const count = allProfiles.length;
    profileCount.textContent = `${count} profile${count !== 1 ? 's' : ''}`;
}

function createCardElement(profile, index) {
    const card = document.createElement('div');
    card.className = 'profile-card';
    card.style.animationDelay = `${index * 0.08}s`;
    card.dataset.id = profile.id;
    
    const avatarUrl = profile.image_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name)}&background=0f172a&color=06b6d4&size=200&bold=true&font-size=0.4`;
    
    const timestamp = profile.created_at ? formatDate(profile.created_at) : '';
    
    const emailHtml = profile.email ? `
        <div class="card-detail">
            <span class="detail-icon">📧</span>
            <span class="detail-text">${escapeHtml(profile.email)}</span>
        </div>` : '';
    
    const locationHtml = profile.location ? `
        <div class="card-detail">
            <span class="detail-icon">📍</span>
            <span class="detail-text">${escapeHtml(profile.location)}</span>
        </div>` : '';
    
    card.innerHTML = `
        <div class="card-header">
            <div class="card-header-pattern"></div>
        </div>
        <div class="card-avatar-wrapper">
            <img class="card-avatar" src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(profile.name)}" onerror="this.src='https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name)}&background=0f172a&color=06b6d4&size=200'">
        </div>
        <div class="card-body">
            <h3 class="card-name">${escapeHtml(profile.name)}</h3>
            <p class="card-bio">${escapeHtml(profile.bio)}</p>
            <div class="card-details">
                ${emailHtml}
                ${locationHtml}
            </div>
        </div>
        <div class="card-footer">
            <span class="card-timestamp">${timestamp}</span>
            <div class="card-actions">
                <button class="btn-edit" onclick="startEdit(${profile.id})" title="Edit profile">
                    ✏️ Edit
                </button>
                <button class="btn-delete" onclick="confirmDelete(${profile.id})" title="Delete profile">
                    🗑️ Delete
                </button>
            </div>
        </div>
    `;
    
    return card;
}

// ===== EDIT =====
function startEdit(id) {
    const profile = allProfiles.find(p => p.id === id);
    if (!profile) return;
    
    isEditing = true;
    document.getElementById('edit-id').value = id;
    document.getElementById('name').value = profile.name;
    document.getElementById('bio').value = profile.bio;
    document.getElementById('image_url').value = profile.image_url || '';
    document.getElementById('email').value = profile.email || '';
    document.getElementById('location').value = profile.location || '';
    bioCount.textContent = (profile.bio || '').length;
    
    if (profile.image_url) showImagePreview(profile.image_url);
    
    formTitle.textContent = 'Edit Profile';
    submitBtn.querySelector('.btn-text').textContent = '💾 Update Profile';
    submitBtn.classList.add('editing');
    cancelBtn.style.display = 'block';
    
    // Scroll to form on mobile
    document.querySelector('.form-panel').scrollIntoView({ behavior: 'smooth' });
}

function cancelEdit() {
    isEditing = false;
    document.getElementById('edit-id').value = '';
    formTitle.textContent = 'Create Profile';
    submitBtn.querySelector('.btn-text').textContent = '✨ Generate Profile';
    submitBtn.classList.remove('editing');
    cancelBtn.style.display = 'none';
    resetForm();
}

// ===== DELETE =====
function confirmDelete(id) {
    deleteTargetId = id;
    deleteModal.style.display = 'flex';
    document.getElementById('confirm-delete-btn').onclick = () => executeDelete();
}

function closeDeleteModal() {
    deleteModal.style.display = 'none';
    deleteTargetId = null;
}

async function executeDelete() {
    if (!deleteTargetId) return;
    try {
        await deleteProfile(deleteTargetId);
        allProfiles = allProfiles.filter(p => p.id !== deleteTargetId);
        renderProfiles(filterProfiles(searchInput.value));
        showToast('Profile deleted', 'success');
    } catch (err) {
        showToast('Failed to delete profile', 'error');
    } finally {
        closeDeleteModal();
    }
}

// ===== SEARCH =====
function handleSearch() {
    const query = searchInput.value;
    const filtered = filterProfiles(query);
    renderProfiles(filtered);
}

function filterProfiles(query) {
    if (!query || !query.trim()) return allProfiles;
    const q = query.toLowerCase();
    return allProfiles.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.bio.toLowerCase().includes(q) ||
        (p.location && p.location.toLowerCase().includes(q)) ||
        (p.email && p.email.toLowerCase().includes(q))
    );
}

// ===== UTILITIES =====
function resetForm() {
    profileForm.reset();
    bioCount.textContent = '0';
    removePreview();
    clearErrors();
    uploadedImageUrl = '';
}

function clearErrors() {
    document.querySelectorAll('.form-error').forEach(el => el.textContent = '');
    document.querySelectorAll('.form-input, .form-textarea').forEach(el => el.classList.remove('error'));
}

function showError(elementId, message) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = message;
        // Add error class to the associated input
        const input = el.previousElementSibling;
        if (input) input.classList.add('error');
    }
}

function setLoading(loading) {
    const btnText = submitBtn.querySelector('.btn-text');
    const btnLoader = submitBtn.querySelector('.btn-loader');
    if (loading) {
        btnText.style.display = 'none';
        btnLoader.style.display = 'inline';
        submitBtn.disabled = true;
    } else {
        btnText.style.display = 'inline';
        btnLoader.style.display = 'none';
        submitBtn.disabled = false;
    }
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span class="toast-icon">${type === 'success' ? '✅' : '❌'}</span>
        <span class="toast-message">${escapeHtml(message)}</span>
    `;
    container.appendChild(toast);
    
    // Auto remove after 3.5s
    setTimeout(() => {
        toast.classList.add('removing');
        setTimeout(() => toast.remove(), 400);
    }, 3500);
}

function formatDate(dateStr) {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now - d;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
