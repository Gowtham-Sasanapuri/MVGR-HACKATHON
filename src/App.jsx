import { Navigate, Route, Routes } from 'react-router-dom';
import AdminDashboard from './components/AdminDashboard';
import AuthorRequestForm from './components/AuthorRequestForm';
import QuestionPaperPredictor from './components/QuestionPaperPredictor';
import AILearningAssistant from './components/AILearningAssistant';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/admin-dashboard" replace />} />
      <Route path="/admin-dashboard" element={<AdminDashboard />} />
      <Route path="/author-request" element={<AuthorRequestForm />} />
      <Route path="/question-paper-predictor" element={<QuestionPaperPredictor />} />
      <Route path="/ai-assistant" element={<AILearningAssistant />} />
      <Route path="*" element={<Navigate to="/admin-dashboard" replace />} />
    </Routes>
  );
}

export default App;
