import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
 * Load data files for Node.js environment
 */
export const loadAllData = () => {
  const dataDir = path.join(__dirname, '../../data');
  
  const operatorsData = fs.readFileSync(path.join(dataDir, 'Operators100.txt'), 'utf-8');
  const statusTypesData = fs.readFileSync(path.join(dataDir, 'StatusTypes.txt'), 'utf-8');
  const pizzaStatusesData = fs.readFileSync(path.join(dataDir, 'PizzaStatus.txt'), 'utf-8');
  const certTypesData = fs.readFileSync(path.join(dataDir, 'CertTypes.txt'), 'utf-8');
  const certificationsData = fs.readFileSync(path.join(dataDir, 'Certifications.txt'), 'utf-8');
  
  const operators = parseJSON(operatorsData);
  const statusTypes = parseJSON(statusTypesData);
  const pizzaStatuses = parseJSON(pizzaStatusesData);
  const certTypes = parseJSON(certTypesData);
  const completedCerts = parseCertifications(certificationsData);
  
  return { operators, statusTypes, pizzaStatuses, certTypes, completedCerts };
};

/**
 * Parse concatenated JSON certifications from IMTString format
 * Format: IMTString(12345): {obj1},{obj2},{obj3}...
 * Returns a lookup object: { operatorId: { certTypeId: certData } }
 */
export const parseCertifications = (certificationsData) => {
  const certsRaw = parseJSON(certificationsData);
  const completedLookup = {};
  
  certsRaw.forEach((item, idx) => {
    if (item.text && typeof item.text === 'string') {
      const jsonString = item.text.replace(/^IMTString\(\d+\):\s*/, '');
      if (!jsonString || jsonString.trim().length === 0) {
        return;
      }
      
      // Parse concatenated JSON objects separated by commas
      const certs = [];
      let depth = 0;
      let current = '';
      
      for (let i = 0; i < jsonString.length; i++) {
        const char = jsonString[i];
        
        if (char === '{') {
          depth++;
          current += char;
        } else if (char === '}') {
          depth--;
          current += char;
          
          // When we close an object at depth 0, we have a complete cert
          if (depth === 0 && current.trim()) {
            try {
              const cert = parseJSON(current.trim());
              if (cert && cert.OperatorID && cert.CertTypeID) {
                certs.push(cert);
              }
            } catch (e) {
              // Skip invalid JSON
            }
            current = '';
          }
        } else if (depth > 0) {
          // Inside an object, include everything
          current += char;
        }
        // Skip commas and whitespace between objects (depth === 0)
      }
      
      // Store in lookup by OperatorID -> CertTypeID
      certs.forEach(cert => {
        const opId = cert.OperatorID?.toUpperCase();
        const certId = cert.CertTypeID?.toUpperCase();
        
        if (!completedLookup[opId]) {
          completedLookup[opId] = {};
        }
        completedLookup[opId][certId] = cert;
      });
    }
  });
  
  return completedLookup;
};

/**
 * Get workflow stages for a division (sorted by MobileAppOrder)
 * Joins StatusTypes with PizzaStatus and filters by IsOperator=true from PizzaStatus
 */
export const getWorkflowStages = (statusTypes, pizzaStatuses, divisionId) => {
  return statusTypes
    .filter(st => st.DivisionID === divisionId && !st.isDeleted && st.PizzaStatusID)
    .map(st => {
      // Find matching PizzaStatus by ID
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
 * Find next status in workflow
 * Uses workflow array navigation instead of MobileAppOrder+1 (handles gaps)
 */
export const findNextStatus = (currentStatus, statusTypes, pizzaStatuses, divisionId) => {
  if (!currentStatus || !currentStatus.PizzaStatusID) return null;
  
  const currentPizzaStatus = pizzaStatuses.find(ps => ps.ID === currentStatus.PizzaStatusID);
  const currentMobileOrder = currentPizzaStatus ? parseInt(currentPizzaStatus.MobileAppOrder) : 0;
  
  // Get complete workflow for this division
  const divisionWorkflow = getWorkflowStages(statusTypes, pizzaStatuses, divisionId);
  
  // Find current position in workflow using ID/Id field
  const currentIndex = divisionWorkflow.findIndex(st => 
    (st.ID || st.Id) === (currentStatus.ID || currentStatus.Id)
  );
  
  // Return next stage (handles gaps automatically)
  if (currentIndex >= 0 && currentIndex < divisionWorkflow.length - 1) {
    return divisionWorkflow[currentIndex + 1];
  }
  
  return null;
};

/**
 * Filter required certifications with Service Agreement logic
 */
export const filterRequiredCerts = (certTypes, pizzaStatusId, divisionId) => {
  return certTypes.filter(cert => {
    const matchesStatus = cert.PizzaStatusID?.toUpperCase() === pizzaStatusId?.toUpperCase();
    const matchesDivision = cert.DivisionID === divisionId;
    
    if (!matchesStatus || !matchesDivision) return false;
    
    // Three-layer Service Agreement filter
    const isServiceAgreement = cert.CertTypeName?.toLowerCase().includes('service agreement');
    if (isServiceAgreement) {
      const isProvider = cert.ProviderCode !== null && cert.ProviderCode !== undefined;
      const isExempt = cert.IsProviderExempt === true;
      return isExempt || !isProvider;
    }
    
    return true;
  });
};

/**
 * Calculate certification gaps
 */
export const calculateCertificationGaps = (operator, currentStatus, nextStatus, certTypes, completedCerts) => {
  if (!nextStatus) return { required: [], completed: [], missing: [] };
  
  const opId = operator.OperatorID?.toUpperCase();
  const operatorCerts = completedCerts[opId] || {};
  
  const requiredCerts = filterRequiredCerts(
    certTypes, 
    nextStatus.PizzaStatusID, 
    operator.DivisionID
  );
  
  const completed = [];
  const missing = [];
  
  requiredCerts.forEach(cert => {
    const certId = cert.CertTypeID?.toUpperCase();
    if (operatorCerts[certId]) {
      completed.push({ ...cert, completedData: operatorCerts[certId] });
    } else {
      missing.push(cert);
    }
  });
  
  return { required: requiredCerts, completed, missing };
};
