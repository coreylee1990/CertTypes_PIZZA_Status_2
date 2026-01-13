import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import OperatorCertAnalyzer from './OperatorCertAnalyzer'
import OperatorProfile from './OperatorProfile'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<OperatorCertAnalyzer />} />
        <Route path="/operator/:operatorId" element={<OperatorProfile />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
)
