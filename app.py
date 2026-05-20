import os
import re
import uuid
import sqlite3
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from werkzeug.utils import secure_filename

app = Flask(__name__)
CORS(app)

# Configuration
UPLOAD_FOLDER = 'uploads'
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 5 * 1024 * 1024  # 5MB
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

# Create uploads directory if it doesn't exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def get_db():
    """Returns a sqlite3 connection with Row factory."""
    conn = sqlite3.connect('profiles.db')
    conn.row_factory = sqlite3.Row
    return conn


def dict_from_row(row):
    """Converts a sqlite3.Row to a dict."""
    return dict(row)


def allowed_file(filename):
    """Checks if the file extension is allowed."""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def init_db():
    """Initialize the database and create the profiles table if it doesn't exist."""
    conn = get_db()
    try:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                bio TEXT NOT NULL,
                image_url TEXT DEFAULT '',
                email TEXT DEFAULT '',
                location TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        conn.commit()
    finally:
        conn.close()


# Initialize database on startup
init_db()


# --- Routes ---

@app.route('/')
def serve_index():
    """Serve index.html."""
    return send_from_directory('.', 'index.html')


@app.route('/style.css')
def serve_css():
    """Serve style.css."""
    return send_from_directory('.', 'style.css')


@app.route('/script.js')
def serve_js():
    """Serve script.js."""
    return send_from_directory('.', 'script.js')


@app.route('/profiles', methods=['GET'])
def get_profiles():
    """Return all profiles ordered by created_at DESC."""
    try:
        conn = get_db()
        rows = conn.execute('SELECT * FROM profiles ORDER BY created_at DESC').fetchall()
        conn.close()
        profiles = [dict_from_row(row) for row in rows]
        return jsonify(profiles), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/profiles', methods=['POST'])
def create_profile():
    """Create a new profile."""
    try:
        data = request.get_json()

        # Validate name
        name = data.get('name', '').strip()
        if not name or len(name) > 100:
            return jsonify({'error': 'Name is required and must be between 1 and 100 characters.'}), 400

        # Validate bio
        bio = data.get('bio', '').strip()
        if not bio or len(bio) > 500:
            return jsonify({'error': 'Bio is required and must be between 1 and 500 characters.'}), 400

        # Validate email if provided
        email = data.get('email', '').strip()
        if email and not re.match(r'^[^@]+@[^@]+\.[^@]+$', email):
            return jsonify({'error': 'Invalid email format.'}), 400

        # Validate location if provided
        location = data.get('location', '').strip()
        if location and len(location) > 100:
            return jsonify({'error': 'Location must be 100 characters or less.'}), 400

        # Handle image_url
        image_url = data.get('image_url', '').strip()
        if not image_url:
            image_url = f'https://ui-avatars.com/api/?name={name}&background=0f172a&color=06b6d4&size=200&bold=true&font-size=0.4'

        conn = get_db()
        cursor = conn.execute(
            'INSERT INTO profiles (name, bio, image_url, email, location) VALUES (?, ?, ?, ?, ?)',
            (name, bio, image_url, email, location)
        )
        conn.commit()

        # Fetch the created profile
        new_profile = conn.execute('SELECT * FROM profiles WHERE id = ?', (cursor.lastrowid,)).fetchone()
        conn.close()

        return jsonify(dict_from_row(new_profile)), 201

    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/profiles/<int:profile_id>', methods=['PUT'])
def update_profile(profile_id):
    """Update an existing profile."""
    try:
        conn = get_db()
        existing = conn.execute('SELECT * FROM profiles WHERE id = ?', (profile_id,)).fetchone()

        if not existing:
            conn.close()
            return jsonify({'error': 'Profile not found.'}), 404

        data = request.get_json()

        # Validate name
        name = data.get('name', '').strip()
        if not name or len(name) > 100:
            conn.close()
            return jsonify({'error': 'Name is required and must be between 1 and 100 characters.'}), 400

        # Validate bio
        bio = data.get('bio', '').strip()
        if not bio or len(bio) > 500:
            conn.close()
            return jsonify({'error': 'Bio is required and must be between 1 and 500 characters.'}), 400

        # Validate email if provided
        email = data.get('email', '').strip()
        if email and not re.match(r'^[^@]+@[^@]+\.[^@]+$', email):
            conn.close()
            return jsonify({'error': 'Invalid email format.'}), 400

        # Validate location if provided
        location = data.get('location', '').strip()
        if location and len(location) > 100:
            conn.close()
            return jsonify({'error': 'Location must be 100 characters or less.'}), 400

        # Handle image_url
        image_url = data.get('image_url', '').strip()
        if not image_url:
            image_url = f'https://ui-avatars.com/api/?name={name}&background=0f172a&color=06b6d4&size=200&bold=true&font-size=0.4'

        conn.execute(
            'UPDATE profiles SET name = ?, bio = ?, image_url = ?, email = ?, location = ? WHERE id = ?',
            (name, bio, image_url, email, location, profile_id)
        )
        conn.commit()

        updated_profile = conn.execute('SELECT * FROM profiles WHERE id = ?', (profile_id,)).fetchone()
        conn.close()

        return jsonify(dict_from_row(updated_profile)), 200

    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/profiles/<int:profile_id>', methods=['DELETE'])
def delete_profile(profile_id):
    """Delete a profile."""
    try:
        conn = get_db()
        existing = conn.execute('SELECT * FROM profiles WHERE id = ?', (profile_id,)).fetchone()

        if not existing:
            conn.close()
            return jsonify({'error': 'Profile not found.'}), 404

        conn.execute('DELETE FROM profiles WHERE id = ?', (profile_id,))
        conn.commit()
        conn.close()

        return jsonify({'message': 'Profile deleted'}), 200

    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/upload', methods=['POST'])
def upload_image():
    """Upload an image file."""
    try:
        if 'image' not in request.files:
            return jsonify({'error': 'No image file provided.'}), 400

        file = request.files['image']

        if file.filename == '':
            return jsonify({'error': 'No file selected.'}), 400

        if not allowed_file(file.filename):
            return jsonify({'error': 'File type not allowed. Allowed types: png, jpg, jpeg, gif, webp.'}), 400

        original_filename = secure_filename(file.filename)
        filename = f'{uuid.uuid4().hex}_{original_filename}'
        file.save(os.path.join(app.config['UPLOAD_FOLDER'], filename))

        return jsonify({'url': f'/uploads/{filename}'}), 201

    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/uploads/<filename>')
def serve_upload(filename):
    """Serve uploaded files."""
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)


if __name__ == '__main__':
    app.run(debug=True, port=5000)
