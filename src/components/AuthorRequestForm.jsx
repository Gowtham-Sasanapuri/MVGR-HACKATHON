import { useState } from 'react';
import { collection, addDoc, serverTimestamp, getDocs, query, where } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';
import './AuthorRequestForm.css';

const DEPARTMENTS = [
    'Computer Science & Engineering',
    'Electronics & Communication Engineering',
    'Electrical & Electronics Engineering',
    'Mechanical Engineering',
    'Civil Engineering',
    'Information Technology',
    'Chemical Engineering',
    'Other',
];

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const SKILLS = [
    'Web Development',
    'Data Science',
    'Machine Learning',
    'App Development',
    'Cloud Computing',
    'Cyber Security',
    'UI/UX Design',
    'Competitive Programming',
    'Database Management',
    'DevOps',
    'Other',
];

function AuthorRequestForm() {
    const [formData, setFormData] = useState({
        fullName: '',
        rollNumber: '',
        email: '',
        department: '',
        year: '',
        cgpa: '',
        skills: [],
        subjects: '',
        reason: '',
        resume: null,
        sampleLinks: '',
    });
    const [resumeName, setResumeName] = useState('');
    const [customSkill, setCustomSkill] = useState('');

    const [errors, setErrors] = useState({});
    const [submitted, setSubmitted] = useState(false);
    const [submitError, setSubmitError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const validate = () => {
        const newErrors = {};
        if (!formData.fullName.trim()) newErrors.fullName = 'Full name is required';
        if (!formData.rollNumber.trim()) newErrors.rollNumber = 'Roll number is required';
        if (!formData.email.trim()) {
            newErrors.email = 'Email is required';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            newErrors.email = 'Enter a valid email address';
        }
        if (!formData.department) newErrors.department = 'Select your department';
        if (!formData.year) newErrors.year = 'Select your year';
        if (!formData.cgpa.trim()) {
            newErrors.cgpa = 'CGPA is required';
        } else {
            const val = parseFloat(formData.cgpa);
            if (isNaN(val) || val < 0 || val > 10) newErrors.cgpa = 'Enter a valid CGPA (0–10)';
        }
        if (formData.skills.length === 0) newErrors.skills = 'Select at least one skill';
        if (!formData.subjects.trim()) newErrors.subjects = 'Enter at least one subject';
        if (!formData.reason.trim()) {
            newErrors.reason = 'Please explain why you want author access';
        } else if (formData.reason.trim().length < 20) {
            newErrors.reason = 'Please provide a more detailed reason (at least 20 characters)';
        }
        if (!formData.resume) {
            newErrors.resume = 'Please upload your resume';
        }
        return newErrors;
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        if (errors[name]) {
            setErrors((prev) => ({ ...prev, [name]: '' }));
        }
    };

    const handleSkillToggle = (skill) => {
        if (skill === 'Other') {
            setFormData((prev) => {
                const hasOther = prev.skills.includes('Other');
                if (hasOther) {
                    // Remove "Other" and any custom skills that were added
                    setCustomSkill('');
                    return {
                        ...prev,
                        skills: prev.skills.filter((s) => s !== 'Other' && !s.startsWith('Other: ')),
                    };
                }
                return { ...prev, skills: [...prev.skills, 'Other'] };
            });
        } else {
            setFormData((prev) => {
                const exists = prev.skills.includes(skill);
                return {
                    ...prev,
                    skills: exists
                        ? prev.skills.filter((s) => s !== skill)
                        : [...prev.skills, skill],
                };
            });
        }
        if (errors.skills) setErrors((prev) => ({ ...prev, skills: '' }));
    };

    const handleAddCustomSkill = () => {
        const trimmed = customSkill.trim();
        if (!trimmed) return;
        const tag = `Other: ${trimmed}`;
        if (!formData.skills.includes(tag)) {
            setFormData((prev) => ({ ...prev, skills: [...prev.skills, tag] }));
        }
        setCustomSkill('');
        if (errors.skills) setErrors((prev) => ({ ...prev, skills: '' }));
    };

    const handleRemoveCustomSkill = (tag) => {
        setFormData((prev) => ({
            ...prev,
            skills: prev.skills.filter((s) => s !== tag),
        }));
    };

    const handleResumeChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            const allowed = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
            if (!allowed.includes(file.type)) {
                setErrors((prev) => ({ ...prev, resume: 'Only PDF or DOC/DOCX files allowed' }));
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                setErrors((prev) => ({ ...prev, resume: 'File size must be under 5 MB' }));
                return;
            }
            setFormData((prev) => ({ ...prev, resume: file }));
            setResumeName(file.name);
            if (errors.resume) setErrors((prev) => ({ ...prev, resume: '' }));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;

        const validationErrors = validate();
        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            return;
        }

        setSubmitError('');
        setIsSubmitting(true);

        try {
            const normalizedEmail = formData.email.trim().toLowerCase();
            const existingQuery = query(collection(db, 'authors'), where('email', '==', normalizedEmail));
            const existingSnap = await getDocs(existingQuery);
            if (!existingSnap.empty) {
                setSubmitError('A request already exists for this email. Please wait for admin review.');
                setIsSubmitting(false);
                return;
            }

            const resumeFile = formData.resume;
            const fileExt = resumeFile.name.split('.').pop() || 'pdf';
            const safeRoll = formData.rollNumber.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
            const safeName = formData.fullName.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
            const resumePath = `resumes/${safeRoll}_${safeName}_${Date.now()}.${fileExt}`;

            const resumeRef = ref(storage, resumePath);
            await uploadBytes(resumeRef, resumeFile);
            const resumeUrl = await getDownloadURL(resumeRef);

            await addDoc(collection(db, 'authors'), {
                fullName: formData.fullName.trim(),
                rollNumber: formData.rollNumber.trim(),
                email: normalizedEmail,
                department: formData.department,
                year: formData.year,
                cgpa: formData.cgpa.trim(),
                skills: formData.skills,
                subjects: formData.subjects.trim(),
                reason: formData.reason.trim(),
                sampleLinks: formData.sampleLinks.trim(),
                resumeName: resumeFile.name,
                resumePath,
                resumeUrl,
                active: false,
                rejected: false,
                rejectReason: '',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            });

            setSubmitted(true);
        } catch (error) {
            console.error('Error submitting author request:', error);
            setSubmitError(error?.message || 'Failed to submit request. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleReset = () => {
        setFormData({
            fullName: '',
            rollNumber: '',
            email: '',
            department: '',
            year: '',
            cgpa: '',
            skills: [],
            subjects: '',
            reason: '',
            resume: null,
            sampleLinks: '',
        });
        setResumeName('');
        setCustomSkill('');
        setErrors({});
        setSubmitError('');
        setIsSubmitting(false);
        setSubmitted(false);
    };

    if (submitted) {
        return (
            <div className="form-container">
                <div className="success-card animate-in">
                    <div className="success-icon">✓</div>
                    <h2>Request Submitted!</h2>
                    <p>
                        Your request to become an <strong>Author</strong> has been sent to the admin.
                        You'll receive an email at <strong>{formData.email}</strong> once it's reviewed.
                    </p>
                    <button className="btn btn-primary" onClick={handleReset}>
                        Submit Another Request
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="form-container">
            <div className="form-card animate-in">
                <div className="form-header">
                    <div className="header-badge">📝</div>
                    <h1>Request Author Access</h1>
                    <p>
                        As a <strong>Student</strong>, you can view and download resources. Want to
                        contribute by uploading notes, PPTs, or past papers? Request{' '}
                        <strong>Author</strong> access below and an admin will review your application.
                    </p>
                </div>

                <div className="form-stepper">
                    <div className="step active"><span>1</span> Personal Info</div>
                    <div className="step-line"></div>
                    <div className="step active"><span>2</span> Academic</div>
                    <div className="step-line"></div>
                    <div className="step active"><span>3</span> Skills & Docs</div>
                </div>

                <form onSubmit={handleSubmit} noValidate>
                    {submitError && <div className="error-msg submit-error-banner">{submitError}</div>}

                    <fieldset className="form-section">
                        <legend>Personal Information</legend>
                        <div className="form-grid">
                            {/* Full Name */}
                            <div className="form-group">
                                <label htmlFor="fullName">
                                    Full Name <span className="required">*</span>
                                </label>
                                <input
                                    type="text"
                                    id="fullName"
                                    name="fullName"
                                    placeholder="e.g. Gowtham Kumar"
                                    value={formData.fullName}
                                    onChange={handleChange}
                                    className={errors.fullName ? 'input-error' : ''}
                                />
                                {errors.fullName && <span className="error-msg">{errors.fullName}</span>}
                            </div>

                            {/* Roll Number */}
                            <div className="form-group">
                                <label htmlFor="rollNumber">
                                    Roll Number <span className="required">*</span>
                                </label>
                                <input
                                    type="text"
                                    id="rollNumber"
                                    name="rollNumber"
                                    placeholder="e.g. 21BCE7890"
                                    value={formData.rollNumber}
                                    onChange={handleChange}
                                    className={errors.rollNumber ? 'input-error' : ''}
                                />
                                {errors.rollNumber && <span className="error-msg">{errors.rollNumber}</span>}
                            </div>

                            {/* Email */}
                            <div className="form-group">
                                <label htmlFor="email">
                                    College Email <span className="required">*</span>
                                </label>
                                <input
                                    type="email"
                                    id="email"
                                    name="email"
                                    placeholder="e.g. student@mvgr.edu.in"
                                    value={formData.email}
                                    onChange={handleChange}
                                    className={errors.email ? 'input-error' : ''}
                                />
                                {errors.email && <span className="error-msg">{errors.email}</span>}
                            </div>

                            {/* Department */}
                            <div className="form-group">
                                <label htmlFor="department">
                                    Department <span className="required">*</span>
                                </label>
                                <select
                                    id="department"
                                    name="department"
                                    value={formData.department}
                                    onChange={handleChange}
                                    className={errors.department ? 'input-error' : ''}
                                >
                                    <option value="">— Select Department —</option>
                                    {DEPARTMENTS.map((dept) => (
                                        <option key={dept} value={dept}>
                                            {dept}
                                        </option>
                                    ))}
                                </select>
                                {errors.department && <span className="error-msg">{errors.department}</span>}
                            </div>

                            {/* Year */}
                            <div className="form-group">
                                <label htmlFor="year">
                                    Year of Study <span className="required">*</span>
                                </label>
                                <select
                                    id="year"
                                    name="year"
                                    value={formData.year}
                                    onChange={handleChange}
                                    className={errors.year ? 'input-error' : ''}
                                >
                                    <option value="">— Select Year —</option>
                                    {YEARS.map((yr) => (
                                        <option key={yr} value={yr}>
                                            {yr}
                                        </option>
                                    ))}
                                </select>
                                {errors.year && <span className="error-msg">{errors.year}</span>}
                            </div>

                            {/* CGPA */}
                            <div className="form-group">
                                <label htmlFor="cgpa">
                                    CGPA <span className="required">*</span>
                                </label>
                                <input
                                    type="number"
                                    id="cgpa"
                                    name="cgpa"
                                    placeholder="e.g. 8.5"
                                    min="0"
                                    max="10"
                                    step="0.01"
                                    value={formData.cgpa}
                                    onChange={handleChange}
                                    className={errors.cgpa ? 'input-error' : ''}
                                />
                                {errors.cgpa && <span className="error-msg">{errors.cgpa}</span>}
                            </div>
                        </div>
                    </fieldset>

                    <fieldset className="form-section">
                        <legend>Skills & Contribution</legend>

                        {/* Skill Set */}
                        <div className="form-group full-width">
                            <label>
                                Skill Set <span className="required">*</span>
                            </label>
                            <div className="skill-chips">
                                {SKILLS.map((skill) => (
                                    <button
                                        type="button"
                                        key={skill}
                                        className={`chip ${formData.skills.includes(skill) ? 'chip-active' : ''}`}
                                        onClick={() => handleSkillToggle(skill)}
                                    >
                                        {skill}
                                    </button>
                                ))}
                            </div>

                            {/* Custom skill input when "Other" is selected */}
                            {formData.skills.includes('Other') && (
                                <div className="custom-skill-input">
                                    <input
                                        type="text"
                                        placeholder="Type your skill and press Add"
                                        value={customSkill}
                                        onChange={(e) => setCustomSkill(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddCustomSkill(); } }}
                                    />
                                    <button type="button" className="btn-add-skill" onClick={handleAddCustomSkill}>
                                        + Add
                                    </button>
                                </div>
                            )}

                            {/* Show custom-added skill tags */}
                            {formData.skills.filter((s) => s.startsWith('Other: ')).length > 0 && (
                                <div className="custom-skill-tags">
                                    {formData.skills.filter((s) => s.startsWith('Other: ')).map((tag) => (
                                        <span key={tag} className="custom-tag">
                                            {tag.replace('Other: ', '')}
                                            <button type="button" onClick={() => handleRemoveCustomSkill(tag)}>×</button>
                                        </span>
                                    ))}
                                </div>
                            )}

                            {errors.skills && <span className="error-msg">{errors.skills}</span>}
                        </div>

                        {/* Subjects */}
                        <div className="form-group full-width">
                            <label htmlFor="subjects">
                                Subjects You Want to Contribute To <span className="required">*</span>
                            </label>
                            <input
                                type="text"
                                id="subjects"
                                name="subjects"
                                placeholder="e.g. Data Structures, DBMS, Operating Systems"
                                value={formData.subjects}
                                onChange={handleChange}
                                className={errors.subjects ? 'input-error' : ''}
                            />
                            {errors.subjects && <span className="error-msg">{errors.subjects}</span>}
                        </div>

                        {/* Reason */}
                        <div className="form-group full-width">
                            <label htmlFor="reason">
                                Why do you want Author access? <span className="required">*</span>
                            </label>
                            <textarea
                                id="reason"
                                name="reason"
                                rows="4"
                                placeholder="Explain how you plan to contribute — e.g. I have well-organized notes from last semester that I want to share with juniors…"
                                value={formData.reason}
                                onChange={handleChange}
                                className={errors.reason ? 'input-error' : ''}
                            />
                            {errors.reason && <span className="error-msg">{errors.reason}</span>}
                        </div>

                        {/* Resume Upload */}
                        <div className="form-group full-width">
                            <label>
                                Upload Resume <span className="required">*</span>
                            </label>
                            <div className={`file-upload-area ${errors.resume ? 'input-error' : ''}`}>
                                <input
                                    type="file"
                                    id="resume"
                                    accept=".pdf,.doc,.docx"
                                    onChange={handleResumeChange}
                                    className="file-input-hidden"
                                />
                                <label htmlFor="resume" className="file-upload-label">
                                    <span className="upload-icon">📄</span>
                                    {resumeName ? (
                                        <span className="file-name">{resumeName}</span>
                                    ) : (
                                        <span>Drag & drop or <strong>click to browse</strong></span>
                                    )}
                                    <span className="file-hint">PDF or DOC up to 5 MB</span>
                                </label>
                            </div>
                            {errors.resume && <span className="error-msg">{errors.resume}</span>}
                        </div>

                        {/* Sample Links (optional) */}
                        <div className="form-group full-width">
                            <label htmlFor="sampleLinks">
                                Sample Resource Links <span className="optional">(optional)</span>
                            </label>
                            <input
                                type="text"
                                id="sampleLinks"
                                name="sampleLinks"
                                placeholder="e.g. Google Drive or GitHub links to your notes"
                                value={formData.sampleLinks}
                                onChange={handleChange}
                            />
                        </div>
                    </fieldset>

                    <div className="form-actions">
                        <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                            {isSubmitting ? 'Submitting...' : 'Submit Request'}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={handleReset}>
                            Reset
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default AuthorRequestForm;
