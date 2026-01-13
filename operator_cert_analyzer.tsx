import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, FileText } from 'lucide-react';

// Import data files
import operatorsData from './data/Operators100.txt?raw';
import statusTypesData from './data/StatusTypes.txt?raw';
import pizzaStatusesData from './data/PizzaStatus.txt?raw';
import certTypesData from './data/CertTypes.txt?raw';

export default function OperatorCertAnalyzer() {
  const [operators, setOperators] = useState([]);
  const [statusTypes, setStatusTypes] = useState([]);
  const [pizzaStatuses, setPizzaStatuses] = useState([]);
  const [certTypes, setCertTypes] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);

  const parseJSON = (text) => {
    try {
      return JSON.parse(text);
    } catch (e) {
      console.error('Parse error:', e);
      return [];
    }
  };

  // Load data files automatically on mount
  useEffect(() => {
    const loadData = () => {
      try {
        const ops = parseJSON(operatorsData);
        const sts = parseJSON(statusTypesData);
        const pzs = parseJSON(pizzaStatusesData);
        const cts = parseJSON(certTypesData);
        
        setOperators(Array.isArray(ops) ? ops : []);
        setStatusTypes(Array.isArray(sts) ? sts : []);
        setPizzaStatuses(Array.isArray(pzs) ? pzs : []);
        setCertTypes(Array.isArray(cts) ? cts : []);
        setDataLoaded(true);
        
        console.log('Data loaded successfully:', {
          operators: ops.length,
          statusTypes: sts.length,
          pizzaStatuses: pzs.length,
          certTypes: cts.length
        });
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };
    
    loadData();
  }, []);

  const analyzeOperators = () => {
    setLoading(true);
    const analysisResults = [];

    operators.forEach(operator => {
      // Step 1: Get operator's current StatusType
      const currentStatus = statusTypes.find(st => st.Id === operator.StatusID);
      
      if (!currentStatus) {
        analysisResults.push({
          operator,
          error: 'Current status not found',
          missingCerts: []
        });
        return;
      }

      // Step 2 & 3: Find next StatusType based on MobileAppOrder
      const currentPizzaStatus = pizzaStatuses.find(ps => ps.ID === currentStatus.PizzaStatusID);
      
      if (!currentPizzaStatus) {
        analysisResults.push({
          operator,
          currentStatus,
          error: 'Current PizzaStatus not found',
          missingCerts: []
        });
        return;
      }

      const currentMobileOrder = currentPizzaStatus.MobileAppOrder;
      const nextMobileOrder = currentMobileOrder + 1;

      // Find all StatusTypes in same division with next MobileAppOrder
      const nextStatuses = statusTypes.filter(st => {
        if (st.DivisionID !== operator.DivisionID || st.isDeleted) return false;
        const ps = pizzaStatuses.find(p => p.ID === st.PizzaStatusID);
        return ps && ps.MobileAppOrder === nextMobileOrder && ps.IsOperator === true && ps.IsProvider !== true;
      });

      if (nextStatuses.length === 0) {
        analysisResults.push({
          operator,
          currentStatus,
          nextStatus: null,
          message: 'At final stage or no next stage found',
          missingCerts: []
        });
        return;
      }

      // Use first next status (could be multiple alternative paths)
      const nextStatus = nextStatuses[0];

      // Step 4: Get next StatusType's PizzaStatusID
      const nextPizzaStatusID = nextStatus.PizzaStatusID;

      // Step 5: Find all CertTypes for next stage (matching division)
      const requiredCerts = certTypes.filter(ct => 
        ct.PizzaStatusID === nextPizzaStatusID && 
        !ct.isDeleted &&
        ct.DivisionID === operator.DivisionID
      );

      // Step 6: For now, we'll list all required certs
      // (In real implementation, you'd compare against operator's completed certs)
      analysisResults.push({
        operator,
        currentStatus,
        nextStatus,
        missingCerts: requiredCerts,
        readyToProgress: requiredCerts.length === 0
      });
    });

    setResults(analysisResults);
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">
          Operator Certification Gap Analyzer
        </h1>

        {/* Data Loading Status */}
        {!dataLoaded ? (
          <div className="bg-white rounded-lg shadow p-6 mb-8">
            <div className="flex items-center justify-center">
              <div className="animate-pulse text-gray-600">Loading data files...</div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow p-6 mb-8">
            <h2 className="text-xl font-semibold mb-4">Data Files Status</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-500" />
                <span className="text-sm">Operators100.txt ({operators.length} records)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-500" />
                <span className="text-sm">StatusTypes.txt ({statusTypes.length} records)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-500" />
                <span className="text-sm">PizzaStatus.txt ({pizzaStatuses.length} records)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-500" />
                <span className="text-sm">CertTypes.txt ({certTypes.length} records)</span>
              </div>
            </div>

            <button
              onClick={analyzeOperators}
              disabled={!dataLoaded || loading}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              {loading ? 'Analyzing...' : 'Analyze All Operators'}
            </button>
          </div>
        )}

        {/* Data Summary */}
        {dataLoaded && (
          <div className="bg-white rounded-lg shadow p-6 mb-8">
            <h2 className="text-xl font-semibold mb-4">Data Loaded</h2>
            <div className="grid grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-3xl font-bold text-blue-600">{operators.length}</div>
                <div className="text-sm text-gray-600">Operators</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-green-600">{statusTypes.length}</div>
                <div className="text-sm text-gray-600">Status Types</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-purple-600">{pizzaStatuses.length}</div>
                <div className="text-sm text-gray-600">Pizza Statuses</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-orange-600">{certTypes.length}</div>
                <div className="text-sm text-gray-600">Cert Types</div>
              </div>
            </div>
          </div>
        )}

        {/* Results */}
        {results.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold mb-4">Analysis Results</h2>
            {results.map((result, idx) => (
              <div key={idx} className="bg-white rounded-lg shadow p-6">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold">
                      {result.operator.FirstName} {result.operator.LastName}
                    </h3>
                    <p className="text-sm text-gray-600">
                      Division: {result.operator.DivisionID} | Email: {result.operator.Email}
                    </p>
                  </div>
                  {result.readyToProgress ? (
                    <CheckCircle className="w-6 h-6 text-green-500" />
                  ) : (
                    <AlertCircle className="w-6 h-6 text-orange-500" />
                  )}
                </div>

                {result.error && (
                  <div className="bg-red-50 border border-red-200 rounded p-3 mb-4">
                    <p className="text-red-800">{result.error}</p>
                  </div>
                )}

                {result.currentStatus && (
                  <div className="mb-4">
                    <p className="text-sm font-medium text-gray-700">
                      Current Stage: <span className="text-blue-600">{result.currentStatus.Status}</span>
                    </p>
                    {result.nextStatus && (
                      <p className="text-sm font-medium text-gray-700">
                        Next Stage: <span className="text-green-600">{result.nextStatus.Status}</span>
                      </p>
                    )}
                    {result.message && (
                      <p className="text-sm text-gray-600 mt-2">{result.message}</p>
                    )}
                  </div>
                )}

                {result.missingCerts && result.missingCerts.length > 0 && (
                  <div>
                    <h4 className="font-medium text-gray-900 mb-2">
                      Required Certifications ({result.missingCerts.length}):
                    </h4>
                    <div className="space-y-2">
                      {result.missingCerts.map((cert, certIdx) => (
                        <div key={certIdx} className="bg-gray-50 rounded p-3 border border-gray-200">
                          <div className="flex items-start">
                            <FileText className="w-4 h-4 text-gray-400 mt-1 mr-2 flex-shrink-0" />
                            <div className="flex-1">
                              <p className="font-medium text-gray-900">{cert.Certification}</p>
                              <p className="text-sm text-gray-600">{cert.Description}</p>
                              {cert.Instructions && (
                                <p className="text-xs text-gray-500 mt-1">{cert.Instructions}</p>
                              )}
                              {cert.isRequired && (
                                <span className="inline-block mt-2 px-2 py-1 bg-red-100 text-red-800 text-xs rounded">
                                  Required
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}