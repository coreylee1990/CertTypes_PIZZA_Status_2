import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, User, MapPin, Briefcase, CheckCircle, AlertCircle, FileText } from 'lucide-react';
import { loadAllData, getWorkflowStages, findNextStatus, calculateCertificationGaps } from './utils/dataUtils';

export default function OperatorProfile() {
  const { operatorId } = useParams();
  const navigate = useNavigate();
  
  const [operator, setOperator] = useState(null);
  const [currentStatus, setCurrentStatus] = useState(null);
  const [nextStatus, setNextStatus] = useState(null);
  const [workflowStages, setWorkflowStages] = useState([]);
  const [requiredCerts, setRequiredCerts] = useState([]);
  const [completedCerts, setCompletedCerts] = useState([]);
  const [missingCerts, setMissingCerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadOperatorData();
  }, [operatorId]);

  const loadOperatorData = () => {
    setLoading(true);
    
    try {
      const data = loadAllData();
      const { operators, statusTypes, pizzaStatuses, certTypes, completedCerts: allCompletedCerts } = data;
      
      // Find the operator
      const op = operators.find(o => o.ID.toUpperCase() === operatorId.toUpperCase());
      if (!op) {
        console.error('Operator not found');
        setLoading(false);
        return;
      }
      
      // Skip if disqualified or terminated
      if (op.Status && (op.Status.toUpperCase().includes('DISQUALIFIED') || 
                        op.Status.toUpperCase().includes('TERM'))) {
        setOperator(op);
        setLoading(false);
        return;
      }
      
      setOperator(op);
      
      // Get current status
      const current = statusTypes.find(st => st.ID === op.StatusID || st.Id === op.StatusID);
      setCurrentStatus(current);
      
      if (!current || !current.PizzaStatusID) {
        setLoading(false);
        return;
      }
      
      // Get workflow stages using shared utility
      const divisionStages = getWorkflowStages(statusTypes, pizzaStatuses, op.DivisionID);
      setWorkflowStages(divisionStages);
      
      // Find next status using shared utility
      const next = findNextStatus(current, statusTypes, pizzaStatuses, op.DivisionID);
      setNextStatus(next);
      
      if (!next) {
        setLoading(false);
        return;
      }
      
      // Calculate certification gaps for NEXT stage only (matching index page behavior)
      const gaps = calculateCertificationGaps(op, current, next, certTypes, allCompletedCerts);
      
      setRequiredCerts(gaps.required);
      
      // Map completed certs with their data
      const completedWithData = gaps.completed.map(req => {
        const completion = allCompletedCerts[op.ID.toUpperCase()]?.[req.ID.toUpperCase()];
        return completion ? {
          ...req,
          certName: completion.certName,
          date: completion.date
        } : req;
      }).filter(cert => cert.certName); // Only include if we have completion data
      
      setCompletedCerts(completedWithData);
      setMissingCerts(gaps.missing);
      
    } catch (error) {
      console.error('Error loading operator data:', error);
    }
    
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading operator profile...</p>
        </div>
      </div>
    );
  }

  if (!operator) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900">Operator Not Found</h2>
          <button
            onClick={() => navigate('/')}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Back to List
          </button>
        </div>
      </div>
    );
  }

  const isDisqualifiedOrTerm = operator.Status && 
    (operator.Status.toUpperCase().includes('DISQUALIFIED') || 
     operator.Status.toUpperCase().includes('TERM'));

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <button
            onClick={() => navigate('/')}
            className="flex items-center text-gray-600 hover:text-gray-900 mb-4"
          >
            <ArrowLeft className="h-5 w-5 mr-2" />
            Back to Operators List
          </button>
          
          <div className="flex items-center space-x-4">
            <div className="h-16 w-16 bg-blue-100 rounded-full flex items-center justify-center">
              <User className="h-8 w-8 text-blue-600" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                {operator.FirstName} {operator.LastName}
              </h1>
              <p className="text-sm text-gray-500 font-mono mt-1">{operator.ID}</p>
              <div className="flex items-center space-x-4 mt-1 text-gray-600">
                <div className="flex items-center">
                  <MapPin className="h-4 w-4 mr-1" />
                  {operator.DivisionID}
                </div>
                <div className="flex items-center">
                  <Briefcase className="h-4 w-4 mr-1" />
                  {currentStatus?.Status || operator.Status || 'Unknown Status'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {isDisqualifiedOrTerm ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6">
            <div className="flex items-center">
              <AlertCircle className="h-6 w-6 text-red-600 mr-3" />
              <div>
                <h3 className="text-lg font-semibold text-red-900">
                  {operator.Status.toUpperCase().includes('DISQUALIFIED') ? 'Disqualified' : 'Terminated'}
                </h3>
                <p className="text-red-700">
                  This operator is not eligible for workflow progression.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Progress Timeline */}
            {workflowStages.length > 0 && (
              <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
                <h2 className="text-xl font-semibold text-gray-900 mb-4">Workflow Progress</h2>
                <div className="relative">
                  <div className="flex items-center justify-between">
                    {workflowStages.map((stage, idx) => {
                      const currentStatusId = (currentStatus?.ID || currentStatus?.Id || '').toUpperCase();
                      const stageId = (stage.ID || stage.Id || '').toUpperCase();
                      const isCurrent = stageId === currentStatusId;
                      const currentOrder = workflowStages.findIndex(s => 
                        ((s.ID || s.Id || '').toUpperCase() === currentStatusId)
                      );
                      const isPast = currentOrder >= 0 && idx < currentOrder;
                      const isFuture = currentOrder >= 0 && idx > currentOrder;
                      
                      return (
                        <div key={stage.ID || stage.Id} className="flex flex-col items-center flex-1">
                          <div
                            className={`h-10 w-10 rounded-full flex items-center justify-center text-sm font-semibold ${
                              isCurrent
                                ? 'bg-blue-600 text-white'
                                : isPast
                                ? 'bg-green-500 text-white'
                                : 'bg-gray-200 text-gray-600'
                            }`}
                          >
                            {isPast ? <CheckCircle className="h-6 w-6" /> : idx + 1}
                          </div>
                          <div className="mt-2 text-center">
                            <p className={`text-xs font-medium ${
                              isCurrent ? 'text-blue-600' : 'text-gray-600'
                            }`}>
                              {stage.Status}
                            </p>
                          </div>
                          {idx < workflowStages.length - 1 && (
                            <div
                              className={`absolute top-5 h-1 ${
                                isPast ? 'bg-green-500' : 'bg-gray-200'
                              }`}
                              style={{
                                left: `${((idx + 0.5) / workflowStages.length) * 100}%`,
                                width: `${(1 / workflowStages.length) * 100}%`,
                              }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Next Stage Info */}
            {nextStatus && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
                <h3 className="text-lg font-semibold text-blue-900 mb-2">
                  Next Stage: {nextStatus.Status}
                </h3>
                <p className="text-blue-700">
                  {missingCerts.length === 0 ? (
                    <span className="flex items-center">
                      <CheckCircle className="h-5 w-5 mr-2" />
                      All requirements met! Ready to advance.
                    </span>
                  ) : (
                    `Complete ${missingCerts.length} missing certification${missingCerts.length !== 1 ? 's' : ''} to advance.`
                  )}
                </p>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-6">
              {/* Documents Needed */}
              <div className="bg-white rounded-lg shadow-lg p-6">
                <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center">
                  <AlertCircle className="h-6 w-6 text-orange-500 mr-2" />
                  Documents Needed ({missingCerts.length})
                </h2>
                {missingCerts.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-2" />
                    <p>No missing documents!</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {missingCerts.map((cert) => (
                      <div
                        key={cert.ID}
                        className="p-4 bg-orange-50 border border-orange-200 rounded-lg"
                      >
                        <div className="flex items-start">
                          <FileText className="h-5 w-5 text-orange-600 mr-3 mt-0.5 flex-shrink-0" />
                          <div>
                            <h4 className="font-medium text-gray-900">{cert.Certification}</h4>
                            {cert.Description && (
                              <p className="text-sm text-gray-600 mt-1">{cert.Description}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Documents Completed */}
              <div className="bg-white rounded-lg shadow-lg p-6">
                <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center">
                  <CheckCircle className="h-6 w-6 text-green-500 mr-2" />
                  Documents Completed ({completedCerts.length})
                </h2>
                {completedCerts.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <FileText className="h-12 w-12 text-gray-300 mx-auto mb-2" />
                    <p>No completed documents yet.</p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {completedCerts.map((cert, idx) => (
                      <div
                        key={idx}
                        className="p-4 bg-green-50 border border-green-200 rounded-lg"
                      >
                        <div className="flex items-start">
                          <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                          <div className="flex-1">
                            <h4 className="font-medium text-gray-900">{cert.Cert}</h4>
                            {cert.Date && (
                              <p className="text-sm text-gray-600 mt-1">
                                Completed: {new Date(cert.Date).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
