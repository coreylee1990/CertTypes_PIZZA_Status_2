import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, FileText, Info, AlertTriangle } from 'lucide-react';
import { loadAllData, findNextStatus, calculateCertificationGaps, getWorkflowStages, parseJSON } from './utils/dataUtils';

// Import data files
import operatorsData from '../data/Operators100.txt?raw';
import statusTypesData from '../data/StatusTypes.txt?raw';
import pizzaStatusesData from '../data/PizzaStatus.txt?raw';
import certTypesData from '../data/CertTypes.txt?raw';
import certificationsData from '../data/Certifications.txt?raw';

export default function OperatorCertAnalyzer() {
  const [operators, setOperators] = useState([]);
  const [statusTypes, setStatusTypes] = useState([]);
  const [pizzaStatuses, setPizzaStatuses] = useState([]);
  const [certTypes, setCertTypes] = useState([]);
  const [completedCerts, setCompletedCerts] = useState({});
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);

  // Load data files automatically on mount
  useEffect(() => {
    const loadData = () => {
      try {
        const ops = parseJSON(operatorsData);
        const sts = parseJSON(statusTypesData);
        const pzs = parseJSON(pizzaStatusesData);
        const cts = parseJSON(certTypesData);
        
        // Parse Certifications.txt - handle IMTString format with concatenated JSON objects
        const certsRaw = parseJSON(certificationsData);
        const completedLookup = {};
        
        console.log('Raw certifications data items:', certsRaw.length);
        
        certsRaw.forEach((item, idx) => {
          if (item.text && typeof item.text === 'string') {
            // Remove IMTString wrapper: "IMTString(384828): {...}{...}{...}"
            let jsonText = item.text;
            const imtMatch = jsonText.match(/^IMTString\(\d+\):\s*(.+)$/);
            if (imtMatch) {
              jsonText = imtMatch[1];
            }
            
            console.log(`Processing item ${idx}, text length: ${jsonText.length}`);
            
            // Split concatenated JSON objects - format is {obj1},{obj2},{obj3}...
            const jsonObjects = [];
            let depth = 0;
            let currentObj = '';
            let i = 0;
            
            while (i < jsonText.length) {
              const char = jsonText[i];
              
              if (char === '{') {
                depth++;
                currentObj += char;
              } else if (char === '}') {
                depth--;
                currentObj += char;
                
                // When we've closed all brackets, we have a complete object
                if (depth === 0 && currentObj.trim()) {
                  try {
                    const parsed = JSON.parse(currentObj);
                    if (parsed.OperatorID && parsed.CertTypeID) {
                      jsonObjects.push(parsed);
                    }
                  } catch (e) {
                    console.error('Failed to parse cert object:', e.message);
                  }
                  currentObj = '';
                  
                  // Skip any commas or whitespace before the next object
                  while (i + 1 < jsonText.length && (jsonText[i + 1] === ',' || jsonText[i + 1] === ' ' || jsonText[i + 1] === '\n' || jsonText[i + 1] === '\r' || jsonText[i + 1] === '\t')) {
                    i++;
                  }
                }
              } else if (depth > 0) {
                // Only add characters when we're inside an object
                currentObj += char;
              }
              
              i++;
            }
            
            console.log(`Parsed ${jsonObjects.length} certification objects from item ${idx}`);
            
            // Build lookup from all parsed certification objects
            jsonObjects.forEach(cert => {
              if (!completedLookup[cert.OperatorID]) {
                completedLookup[cert.OperatorID] = {};
              }
              completedLookup[cert.OperatorID][cert.CertTypeID] = {
                isApproved: cert.isApproved,
                date: cert.Date,
                certName: cert.Cert,
                attachments: cert.Attachments
              };
            });
          }
        });
        
        setOperators(Array.isArray(ops) ? ops : []);
        setStatusTypes(Array.isArray(sts) ? sts : []);
        setPizzaStatuses(Array.isArray(pzs) ? pzs : []);
        setCertTypes(Array.isArray(cts) ? cts : []);
        setCompletedCerts(completedLookup);
        setDataLoaded(true);
        
        // Count total certifications
        let totalCerts = 0;
        let approvedCerts = 0;
        Object.values(completedLookup).forEach(opCerts => {
          Object.values(opCerts).forEach(cert => {
            totalCerts++;
            if (cert.isApproved) approvedCerts++;
          });
        });
        
        console.log('Data loaded successfully:', {
          operators: ops.length,
          statusTypes: sts.length,
          pizzaStatuses: pzs.length,
          certTypes: cts.length,
          operatorsWithCerts: Object.keys(completedLookup).length,
          totalCertifications: totalCerts,
          approvedCertifications: approvedCerts
        });
        
        // Debug: Check which operators from Operators100 have completions
        const completedOpIDs = Object.keys(completedLookup);
        console.log('🔍 ALL Operator IDs with completions:', completedOpIDs);
        console.log('🔍 Checking which of the 50 operators have certs:');
        let matchCount = 0;
        ops.forEach(op => {
          if (completedLookup[op.ID]) {
            matchCount++;
            console.log(`  ✅ ${op.FirstName} ${op.LastName} (${op.ID}) - ${Object.keys(completedLookup[op.ID]).length} certs`);
          }
        });
        console.log(`Total matches: ${matchCount} of ${ops.length} operators`);
        
        // Show operators with certs NOT in Operators100
        const ops100IDs = ops.map(o => o.ID.toUpperCase());
        const notInOps100 = completedOpIDs.filter(id => !ops100IDs.includes(id.toUpperCase()));
        if (notInOps100.length > 0) {
          console.log(`❌ ${notInOps100.length} operators with certs NOT in Operators100:`, notInOps100);
        }
        
        // Check case sensitivity issue
        console.log('First operator ID from Ops100:', ops[0]?.ID);
        console.log('First completed cert operator ID:', completedOpIDs[0]);
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };
    
    loadData();
  }, []);

  // Use shared utility - no longer need custom implementation

  const analyzeOperators = () => {
    setLoading(true);
    const analysisResults = [];

    operators.forEach(operator => {
      // Filter out DISQUALIFIED and TERM operators
      if (operator.Status && (operator.Status.toUpperCase().includes('DISQUALIFIED') || operator.Status.toUpperCase().includes('TERM'))) {
        return; // Skip this operator
      }
      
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

      // Get all operator workflow stages for progress bar using shared utility
      const allOperatorStages = getWorkflowStages(statusTypes, pizzaStatuses, operator.DivisionID);
      const currentStageIndex = allOperatorStages.findIndex(st => (st.Id || st.ID) === (currentStatus.Id || currentStatus.ID));

      // Step 2 & 3: Find next status using shared utility (handles gaps in MobileAppOrder)
      const nextStatus = findNextStatus(currentStatus, statusTypes, pizzaStatuses, operator.DivisionID);

      if (!nextStatus) {
        analysisResults.push({
          operator,
          currentStatus,
          nextStatus: null,
          nextStatuses: [],
          message: 'At final stage or no next stage found',
          missingCerts: [],
          allOperatorStages,
          currentStageIndex
        });
        return;
      }

      const nextStatuses = [nextStatus]; // For backward compatibility
      
      // Step 4: Get next StatusType's PizzaStatusID
      const nextPizzaStatusID = nextStatus.PizzaStatusID;

      // Step 4.5: Verify this is an operator workflow (not event/provider)
      const nextPizzaStatus = pizzaStatuses.find(ps => ps.ID === nextPizzaStatusID);
      
      if (!nextPizzaStatus || nextPizzaStatus.IsOperator !== true) {
        // Check if it's a provider stage (e.g., IN-SERVICE for providers)
        const isProviderStage = nextPizzaStatus && nextPizzaStatus.IsProvider === true;
        
        // Find the next actual operator status using shared utility
        const nextOperatorStatus = findNextStatus(currentStatus, statusTypes, pizzaStatuses, operator.DivisionID);
        const nextOperatorPizzaStatus = nextOperatorStatus ? 
          pizzaStatuses.find(ps => ps.ID === nextOperatorStatus.PizzaStatusID) : null;

        // Get certifications for the next OPERATOR stage (not the non-operator stage)
        let completedCertsList = [];
        let missingCertsList = [];
        
        if (nextOperatorStatus && nextOperatorStatus.PizzaStatusID) {
          const operatorRequiredCerts = certTypes.filter(ct => 
            ct.PizzaStatusID === nextOperatorStatus.PizzaStatusID && 
            !ct.isDeleted &&
            ct.DivisionID === operator.DivisionID &&
            ct.IsProviderExempt !== true &&  // Exclude provider business formation certs
            ct.isProvider !== true &&  // Exclude provider-only certifications
            !(ct.Certification && (ct.Certification.includes('Service Agreement') || ct.Certification.includes('Schedule A')))  // Explicitly exclude Service Agreement variations
          );

          const operatorCompletions = completedCerts[operator.ID] || {};
          
          operatorRequiredCerts.forEach(cert => {
            const completion = operatorCompletions[cert.ID];
            if (completion && completion.isApproved) {
              completedCertsList.push({
                ...cert,
                completionDate: completion.date,
                certName: completion.certName,
                attachments: completion.attachments
              });
            } else {
              missingCertsList.push(cert);
            }
          });
        }

        // Get ALL completed certifications for this operator (all stages)
        const operatorCompletions = completedCerts[operator.ID] || {};
        const allCompletedCerts = [];
        Object.entries(operatorCompletions).forEach(([certTypeID, completion]) => {
          if (completion.isApproved) {
            allCompletedCerts.push({
              certTypeID,
              certName: completion.certName,
              date: completion.date,
              isApproved: completion.isApproved,
              attachments: completion.attachments
            });
          }
        });

        analysisResults.push({
          operator,
          currentStatus,
          nextStatus,
          nextStatuses,
          nextPizzaStatus,
          nextPizzaStatusID,
          nextOperatorStatus,
          nextOperatorPizzaStatus,
          isProviderStage,
          allCompletedCerts,
          message: isProviderStage 
            ? 'Next stage is a provider workflow (IN-SERVICE)' 
            : 'Next stage is not an operator workflow',
          completedCerts: completedCertsList,
          missingCerts: missingCertsList,
          readyToProgress: missingCertsList.length === 0,
          allOperatorStages,
          currentStageIndex
        });
        return;
      }

      // Step 5: Find all CertTypes for next stage (matching division)
      // Filter out provider-specific certifications
      const requiredCerts = certTypes.filter(ct => 
        ct.PizzaStatusID === nextPizzaStatusID && 
        !ct.isDeleted &&
        ct.DivisionID === operator.DivisionID &&
        ct.IsProviderExempt !== true &&  // Exclude provider business formation certs
        ct.isProvider !== true &&  // Exclude provider-only certifications
        !(ct.Certification && (ct.Certification.includes('Service Agreement') || ct.Certification.includes('Schedule A')))  // Explicitly exclude Service Agreement variations
      );

      // Step 6: Check which certs are completed vs missing
      const operatorCompletions = completedCerts[operator.ID] || {};
      const completedCertsList = [];
      const missingCertsList = [];
      
      // Debug logging for first operator
      if (operator.FirstName === 'Antonio' && operator.LastName === 'Course') {
        console.log('🔍 Antonio Course Debug:', {
          operatorID: operator.ID,
          hasCompletions: Object.keys(operatorCompletions).length > 0,
          completionCertTypeIDs: Object.keys(operatorCompletions),
          requiredCerts: requiredCerts.map(c => ({ id: c.ID, name: c.Cert }))
        });
      }
      
      requiredCerts.forEach(cert => {
        const completion = operatorCompletions[cert.ID];
        if (completion && completion.isApproved) {
          completedCertsList.push({
            ...cert,
            completionDate: completion.date,
            certName: completion.certName,
            attachments: completion.attachments
          });
        } else {
          missingCertsList.push(cert);
        }
      });

      // Get ALL completed certifications for this operator (all stages)
      const allCompletedCerts = [];
      Object.entries(operatorCompletions).forEach(([certTypeID, completion]) => {
        if (completion.isApproved) {
          allCompletedCerts.push({
            certTypeID,
            certName: completion.certName,
            date: completion.date,
            isApproved: completion.isApproved,
            attachments: completion.attachments
          });
        }
      });

      console.log(`📊 ${operator.FirstName} ${operator.LastName}:`, {
        totalCompletedCerts: allCompletedCerts.length,
        forNextStage: completedCertsList.length,
        missing: missingCertsList.length
      });
      
      analysisResults.push({
        operator,
        currentStatus,
        nextStatus,
        nextStatuses,
        nextPizzaStatus,
        completedCerts: completedCertsList,
        missingCerts: missingCertsList,
        allCompletedCerts: allCompletedCerts,
        readyToProgress: missingCertsList.length === 0,
        allOperatorStages,
        currentStageIndex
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
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-semibold">
                          {result.operator.FirstName} {result.operator.LastName}
                          {result.allCompletedCerts && result.allCompletedCerts.length > 0 && (
                            <span className="ml-3 px-3 py-1 bg-green-100 text-green-800 text-sm rounded-full">
                              🎉 {result.allCompletedCerts.length} Completed Certs
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-gray-500 font-mono">{result.operator.ID}</p>
                        <p className="text-sm text-gray-600">
                          Division: {result.operator.DivisionID} | Email: {result.operator.Email}
                        </p>
                      </div>
                      <a
                        href={`/operator/${result.operator.ID}`}
                        className="ml-4 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                      >
                        View Profile
                      </a>
                    </div>
                  </div>
                  {result.readyToProgress ? (
                    <CheckCircle className="w-6 h-6 text-green-500 ml-4" />
                  ) : (
                    <AlertCircle className="w-6 h-6 text-orange-500 ml-4" />
                  )}
                </div>

                {result.error && (
                  <div className="bg-red-50 border border-red-200 rounded p-3 mb-4">
                    <p className="text-red-800">{result.error}</p>
                  </div>
                )}

                {/* Pizza Progress Bar */}
                {result.allOperatorStages && result.allOperatorStages.length > 0 && (
                  <div className="mb-6">
                    <h4 className="text-sm font-medium text-gray-700 mb-3">Progress Timeline</h4>
                    <div className="overflow-x-auto">
                      <div className="flex items-start" style={{ minWidth: 'max-content' }}>
                        {result.allOperatorStages.map((stage, stageIdx) => {
                          const isComplete = stageIdx < result.currentStageIndex;
                          const isCurrent = stageIdx === result.currentStageIndex;
                          const isUpcoming = stageIdx > result.currentStageIndex;
                          
                          // Check if next stage has same MobileAppOrder (for grouping display)
                          const nextStage = result.allOperatorStages[stageIdx + 1];
                          const hasSameMobileOrderAsNext = nextStage && stage.pizzaStatus?.MobileAppOrder === nextStage.pizzaStatus?.MobileAppOrder;
                          const hasSameMobileOrderAsPrev = stageIdx > 0 && result.allOperatorStages[stageIdx - 1].pizzaStatus?.MobileAppOrder === stage.pizzaStatus?.MobileAppOrder;
                          
                          return (
                            <React.Fragment key={stage.Id}>
                              <div className="flex flex-col items-center" style={{ minWidth: '120px', maxWidth: '140px' }}>
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 relative ${
                                  stage.isErroneous ? 'bg-red-500 border-red-600 text-white' :
                                  isComplete ? 'bg-green-500 border-green-500 text-white' :
                                  isCurrent ? 'bg-blue-500 border-blue-500 text-white' :
                                  'bg-gray-200 border-gray-300 text-gray-500'
                                }`}>
                                  {stage.isErroneous ? (
                                    <AlertTriangle className="w-5 h-5" />
                                  ) : isComplete ? '✓' : stage.pizzaStatus?.MobileAppOrder || '?'}
                                </div>
                                <div className={`mt-2 text-xs text-center font-medium px-1 ${
                                  stage.isErroneous ? 'text-red-600' :
                                  isCurrent ? 'text-blue-600' : 'text-gray-600'
                                }`} style={{ lineHeight: '1.2', wordWrap: 'break-word' }}>
                                  {stage.Status}
                                </div>
                                {stage.isErroneous && (
                                  <div className="text-xs text-red-600 mt-1 font-semibold">⚠ Data Error</div>
                                )}
                                {hasSameMobileOrderAsPrev && (
                                  <div className="text-xs text-orange-500 mt-1">(Alt path)</div>
                                )}
                              </div>
                              {stageIdx < result.allOperatorStages.length - 1 && (
                                <div className={`h-1 ${
                                  isComplete ? 'bg-green-500' : 'bg-gray-300'
                                } ${hasSameMobileOrderAsNext ? 'opacity-30' : ''}`} 
                                style={{ 
                                  marginTop: '20px', 
                                  width: hasSameMobileOrderAsNext ? '20px' : '40px',
                                  flexShrink: 0
                                }} />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {result.currentStatus && (
                  <div className="mb-4">
                    <p className="text-sm font-medium text-gray-700">
                      Current Stage: <span className="text-blue-600">{result.currentStatus.Status}</span>
                    </p>
                    
                    {result.nextStatus && (result.message === 'Next stage is not an operator workflow' || result.message === 'Next stage is a provider workflow (IN-SERVICE)') ? (
                      <div className={`mt-3 rounded p-3 ${result.isProviderStage ? 'bg-blue-50 border border-blue-200' : 'bg-yellow-50 border border-yellow-200'}`}>
                        <div className="flex items-start">
                          <Info className={`w-5 h-5 mr-2 flex-shrink-0 mt-0.5 ${result.isProviderStage ? 'text-blue-600' : 'text-yellow-600'}`} />
                          <div className="flex-1">
                            <p className={`text-sm font-medium mb-1 ${result.isProviderStage ? 'text-blue-800' : 'text-yellow-800'}`}>
                              {result.isProviderStage ? 'Provider Stage Note' : 'Data Configuration Issue'}
                            </p>
                            <p className={`text-sm mb-2 ${result.isProviderStage ? 'text-blue-700' : 'text-yellow-700'}`}>
                              {result.isProviderStage 
                                ? `Next sequential stage "${result.nextStatus.Status}" is a provider workflow (not operator-specific)`
                                : `Next sequential stage "${result.nextStatus.Status}" is not an operator workflow`
                              }
                            </p>
                            {result.nextPizzaStatus && (
                              <p className={`text-xs mb-2 ${result.isProviderStage ? 'text-blue-600' : 'text-yellow-600'}`}>
                                PizzaStatus: {result.nextPizzaStatus.Status} (ID: {result.nextPizzaStatusID?.substring(0, 8)}...)
                              </p>
                            )}
                            {result.nextOperatorStatus ? (
                              <div className={`mt-2 pt-2 border-t ${result.isProviderStage ? 'border-blue-300' : 'border-yellow-300'}`}>
                                <p className="text-sm font-medium text-green-700">
                                  Next Operator Stage: <span className="text-green-600">{result.nextOperatorStatus.Status}</span>
                                </p>
                                {result.nextOperatorPizzaStatus && (
                                  <p className="text-xs text-gray-600">
                                    PizzaStatus: {result.nextOperatorPizzaStatus.Status}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <p className={`text-sm mt-2 ${result.isProviderStage ? 'text-blue-700' : 'text-yellow-700'}`}>
                                No operator workflow stages found after current position
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : result.nextStatus ? (
                      <>
                        <p className="text-sm font-medium text-gray-700 mt-1">
                          Next Stage{result.nextStatuses && result.nextStatuses.length > 1 ? 's' : ''}: <span className="text-green-600">{result.nextStatus.Status}</span>
                          {result.nextStatuses && result.nextStatuses.length > 1 && (
                            <span className="text-orange-500 text-xs ml-2">
                              (+{result.nextStatuses.length - 1} alternative path{result.nextStatuses.length > 2 ? 's' : ''})
                            </span>
                          )}
                        </p>
                        {result.nextStatuses && result.nextStatuses.length > 1 && (
                          <div className="mt-2 ml-4 text-xs text-gray-600">
                            {result.nextStatuses.slice(1).map((alt, idx) => (
                              <div key={idx}>• {alt.Status}</div>
                            ))}
                          </div>
                        )}
                        {result.nextPizzaStatus && (
                          <p className="text-xs text-gray-500 mt-1">
                            PizzaStatus: {result.nextPizzaStatus.Status} (ID: {result.nextStatus.PizzaStatusID?.substring(0, 8)}...)
                          </p>
                        )}
                      </>
                    ) : null}
                    
                    {result.message && 
                     result.message !== 'Next stage is not an operator workflow' && 
                     result.message !== 'Next stage is a provider workflow (IN-SERVICE)' && (
                      <p className="text-sm text-gray-600 mt-2">{result.message}</p>
                    )}
                  </div>
                )}

                {/* ALL COMPLETED CERTIFICATIONS (ALL STAGES) */}
                {result.allCompletedCerts && result.allCompletedCerts.length > 0 && (
                  <div className="mb-6">
                    <h4 className="font-medium text-green-900 mb-2 flex items-center">
                      <CheckCircle className="w-5 h-5 text-green-600 mr-2" />
                      ALL Completed Certifications - All Stages ({result.allCompletedCerts.length}):
                    </h4>
                    <div className="space-y-2">
                      {result.allCompletedCerts.map((cert, certIdx) => (
                        <div key={certIdx} className="bg-green-50 rounded p-3 border border-green-200">
                          <div className="flex items-start">
                            <CheckCircle className="w-4 h-4 text-green-600 mt-1 mr-2 flex-shrink-0" />
                            <div className="flex-1">
                              <p className="font-medium text-gray-900">{cert.certName || cert.Certification}</p>
                              {cert.Description && <p className="text-sm text-gray-600">{cert.Description}</p>}
                              {cert.date && (
                                <p className="text-xs text-green-700 mt-1">
                                  Completed: {new Date(cert.date).toLocaleDateString()}
                                </p>
                              )}
                              {cert.isApproved && (
                                <span className="inline-block mt-2 px-2 py-1 bg-green-100 text-green-800 text-xs rounded">
                                  ✓ Approved
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* COMPLETED CERTIFICATIONS FOR NEXT STAGE */}
                {result.completedCerts && result.completedCerts.length > 0 && (
                  <div className="mb-6">
                    <h4 className="font-medium text-green-900 mb-2 flex items-center">
                      <CheckCircle className="w-5 h-5 text-green-600 mr-2" />
                      Completed Certifications FOR NEXT STAGE ({result.completedCerts.length}):
                    </h4>
                    <div className="space-y-2">
                      {result.completedCerts.map((cert, certIdx) => (
                        <div key={certIdx} className="bg-green-50 rounded p-3 border border-green-200">
                          <div className="flex items-start">
                            <CheckCircle className="w-4 h-4 text-green-600 mt-1 mr-2 flex-shrink-0" />
                            <div className="flex-1">
                              <p className="font-medium text-gray-900">{cert.Certification}</p>
                              <p className="text-sm text-gray-600">{cert.Description}</p>
                              {cert.completionDate && (
                                <p className="text-xs text-green-700 mt-1">
                                  Completed: {new Date(cert.completionDate).toLocaleDateString()}
                                </p>
                              )}
                              <span className="inline-block mt-2 px-2 py-1 bg-green-100 text-green-800 text-xs rounded">
                                ✓ Approved
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {result.missingCerts && result.missingCerts.length > 0 && (
                  <div>
                    <h4 className="font-medium text-orange-900 mb-2 flex items-center">
                      <AlertTriangle className="w-5 h-5 text-orange-600 mr-2" />
                      Required Certifications ({result.missingCerts.length}):
                    </h4>
                    <div className="space-y-2">
                      {result.missingCerts.map((cert, certIdx) => (
                        <div key={certIdx} className="bg-orange-50 rounded p-3 border border-orange-200">
                          <div className="flex items-start">
                            <AlertTriangle className="w-4 h-4 text-orange-500 mt-1 mr-2 flex-shrink-0" />
                            <div className="flex-1">
                              <p className="font-medium text-gray-900">{cert.Certification}</p>
                              <p className="text-sm text-gray-600">{cert.Description}</p>
                              {cert.Instructions && (
                                <p className="text-xs text-gray-500 mt-1">{cert.Instructions}</p>
                              )}
                              {cert.isRequired && (
                                <span className="inline-block mt-2 px-2 py-1 bg-orange-100 text-orange-800 text-xs rounded">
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
                
                {result.completedCerts && result.missingCerts && 
                 result.completedCerts.length === 0 && result.missingCerts.length === 0 && (
                  <div className="text-sm text-gray-500 italic">
                    No certifications required for next stage.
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