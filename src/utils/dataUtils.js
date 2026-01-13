// Import data files
import operatorsData from '../../data/Operators100.txt?raw';
import statusTypesData from '../../data/StatusTypes.txt?raw';
import pizzaStatusesData from '../../data/PizzaStatus.txt?raw';
import certTypesData from '../../data/CertTypes.txt?raw';
import certificationsData from '../../data/Certifications.txt?raw';

/**
 * Parse JSON with error handling
 */
export const parseJSON = (text) => {
  try {
    return JSON.parse(text);
  } catch (e) {
    console.error('Parse error:', e);
    return [];
  }
};

/**
 * Parse concatenated JSON certifications from IMTString format
 * Format: IMTString(12345): {obj1},{obj2},{obj3}...
 * Returns a lookup object: { operatorId: { certTypeId: certData } }
 */
export const parseCertifications = () => {
  const certsRaw = parseJSON(certificationsData);
  const completedLookup = {};
  
  certsRaw.forEach((item, idx) => {
    if (item.text && typeof item.text === 'string') {
      // Remove IMTString wrapper
      let jsonText = item.text;
      const imtMatch = jsonText.match(/^IMTString\(\d+\):\s*(.+)$/);
      if (imtMatch) {
        jsonText = imtMatch[1];
      }
      
      // Split concatenated JSON - format is {obj1},{obj2},{obj3}...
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
                const opIdUpper = parsed.OperatorID.toUpperCase();
                if (!completedLookup[opIdUpper]) {
                  completedLookup[opIdUpper] = {};
                }
                completedLookup[opIdUpper][parsed.CertTypeID.toUpperCase()] = {
                  isApproved: parsed.isApproved,
                  date: parsed.Date,
                  certName: parsed.Cert,
                  attachments: parsed.Attachments
                };
              }
              currentObj = '';
              
              // Skip any commas or whitespace before the next object
              while (i + 1 < jsonText.length && (jsonText[i + 1] === ',' || jsonText[i + 1] === ' ' || jsonText[i + 1] === '\n' || jsonText[i + 1] === '\r' || jsonText[i + 1] === '\t')) {
                i++;
              }
            } catch (e) {
              console.error('Failed to parse cert object:', e);
              currentObj = '';
            }
          }
        } else if (depth > 0) {
          // Only add characters when we're inside an object
          currentObj += char;
        }
        
        i++;
      }
    }
  });
  
  return completedLookup;
};

/**
 * Load all data files
 */
export const loadAllData = () => {
  return {
    operators: parseJSON(operatorsData),
    statusTypes: parseJSON(statusTypesData),
    pizzaStatuses: parseJSON(pizzaStatusesData),
    certTypes: parseJSON(certTypesData),
    completedCerts: parseCertifications()
  };
};

/**
 * Filter certifications - exclude Service Agreement and provider-related certs
 */
export const filterRequiredCerts = (certTypes, pizzaStatusId, divisionId) => {
  return certTypes.filter(ct =>
    ct.PizzaStatusID === pizzaStatusId &&
    ct.DivisionID === divisionId &&
    !ct.isDeleted &&
    ct.IsProviderExempt !== true &&
    ct.isProvider !== true &&
    !(ct.Certification && (ct.Certification.includes('Service Agreement') || 
                           ct.Certification.includes('Schedule A')))
  );
};

/**
 * Get workflow stages for a division (IsOperator only)
 */
export const getWorkflowStages = (statusTypes, pizzaStatuses, divisionId) => {
  return statusTypes
    .filter(st => st.DivisionID === divisionId && !st.isDeleted && st.PizzaStatusID)
    .map(st => {
      const ps = pizzaStatuses.find(p => p.ID === st.PizzaStatusID);
      return {
        ...st,
        MobileAppOrder: ps ? parseInt(ps.MobileAppOrder) : 0,
        IsOperator: ps ? ps.IsOperator : false
      };
    })
    .filter(st => st.IsOperator)
    .sort((a, b) => a.MobileAppOrder - b.MobileAppOrder);
};

/**
 * Find next status in workflow (IsOperator only)
 * Searches for the next available operator status for this division
 */
export const findNextStatus = (currentStatus, statusTypes, pizzaStatuses, divisionId) => {
  if (!currentStatus || !currentStatus.PizzaStatusID) return null;
  
  const currentPizzaStatus = pizzaStatuses.find(ps => ps.ID === currentStatus.PizzaStatusID);
  const currentMobileOrder = currentPizzaStatus ? parseInt(currentPizzaStatus.MobileAppOrder) : 0;
  
  // Get all operator statuses for this division, sorted by order
  const divisionWorkflow = getWorkflowStages(statusTypes, pizzaStatuses, divisionId);
  
  // Find current position in workflow
  const currentIndex = divisionWorkflow.findIndex(st => 
    (st.ID || st.Id) === (currentStatus.ID || currentStatus.Id)
  );
  
  // Return next status in workflow (if exists)
  if (currentIndex >= 0 && currentIndex < divisionWorkflow.length - 1) {
    return divisionWorkflow[currentIndex + 1];
  }
  
  return null;
};

/**
 * Calculate certification gaps for an operator
 */
export const calculateCertificationGaps = (operator, currentStatus, nextStatus, certTypes, completedCerts) => {
  if (!nextStatus) return { required: [], completed: [], missing: [] };
  
  const required = filterRequiredCerts(certTypes, nextStatus.PizzaStatusID, operator.DivisionID);
  const opCompletions = completedCerts[operator.ID.toUpperCase()] || {};
  
  const completed = required.filter(req => {
    const completion = opCompletions[req.ID.toUpperCase()];
    return completion && completion.isApproved;
  });
  
  const missing = required.filter(req => {
    const completion = opCompletions[req.ID.toUpperCase()];
    return !completion || !completion.isApproved;
  });
  
  return { required, completed, missing };
};
