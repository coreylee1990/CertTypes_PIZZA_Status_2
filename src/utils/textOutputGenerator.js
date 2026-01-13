import { loadAllData, getWorkflowStages, findNextStatus, calculateCertificationGaps } from './dataUtilsNode.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Generate text file outputs for all UI displays
 * Creates index.txt and individual operator profile text files
 */
export const generateTextOutputs = () => {
  const outputDir = path.join(process.cwd(), 'output');
  const profilesDir = path.join(outputDir, 'operator_profiles');
  
  // Clear and recreate output directories
  if (fs.existsSync(outputDir)) {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
  fs.mkdirSync(outputDir, { recursive: true });
  fs.mkdirSync(profilesDir, { recursive: true });
  
  // Load all data
  const data = loadAllData();
  const { operators, statusTypes, pizzaStatuses, certTypes, completedCerts } = data;
  
  // Filter out DISQUALIFIED and TERM operators
  const activeOperators = operators.filter(op => {
    if (!op.Status) return true;
    const status = op.Status.toUpperCase();
    return !status.includes('DISQUALIFIED') && !status.includes('TERM');
  });
  
  // Generate index file
  let indexContent = '=' .repeat(80) + '\n';
  indexContent += 'OPERATOR CERTIFICATION GAP ANALYSIS - INDEX\n';
  indexContent += '=' .repeat(80) + '\n';
  indexContent += `Generated: ${new Date().toISOString()}\n`;
  indexContent += `Total Operators: ${activeOperators.length}\n`;
  indexContent += '=' .repeat(80) + '\n\n';
  
  // Process each operator
  activeOperators.forEach((operator, idx) => {
    const currentStatus = statusTypes.find(st => 
      (st.ID || st.Id) === operator.StatusID
    );
    
    if (!currentStatus || !currentStatus.PizzaStatusID) {
      indexContent += `${idx + 1}. ${operator.FirstName} ${operator.LastName}\n`;
      indexContent += `   ID: ${operator.ID}\n`;
      indexContent += `   Division: ${operator.DivisionID}\n`;
      indexContent += `   Status: Configuration Error\n\n`;
      return;
    }
    
    // Get workflow and next status
    const workflow = getWorkflowStages(statusTypes, pizzaStatuses, operator.DivisionID);
    const nextStatus = findNextStatus(currentStatus, statusTypes, pizzaStatuses, operator.DivisionID);
    
    // Calculate gaps (even if no next status, for completeness)
    const gaps = nextStatus 
      ? calculateCertificationGaps(operator, currentStatus, nextStatus, certTypes, completedCerts)
      : { required: [], completed: [], missing: [] };
    
    // Add to index
    indexContent += `${idx + 1}. ${operator.FirstName} ${operator.LastName}\n`;
    indexContent += `   ID: ${operator.ID}\n`;
    indexContent += `   Division: ${operator.DivisionID} | Email: ${operator.Email || 'N/A'}\n`;
    indexContent += `   Current Stage: ${currentStatus.Status}\n`;
    
    if (nextStatus) {
      indexContent += `   Next Stage: ${nextStatus.Status}\n`;
      indexContent += `   Missing Certifications: ${gaps.missing.length}\n`;
      
      if (gaps.missing.length > 0) {
        gaps.missing.forEach(cert => {
          indexContent += `     - ${cert.Certification}\n`;
        });
      }
    } else {
      indexContent += `   Next Stage: None (Final stage)\n`;
    }
    
    indexContent += '\n';
    
    // Generate individual profile file
    generateOperatorProfile(operator, currentStatus, nextStatus, workflow, gaps, profilesDir, certTypes, completedCerts);
  });
  
  // Write index file
  fs.writeFileSync(path.join(outputDir, 'index.txt'), indexContent, 'utf8');
  
  console.log(`✓ Generated ${outputDir}/index.txt`);
  console.log(`✓ Generated ${activeOperators.length} operator profile files in ${profilesDir}/`);
};

/**
 * Generate individual operator profile text file
 */
const generateOperatorProfile = (operator, currentStatus, nextStatus, workflow, gaps, profilesDir, certTypes, completedCerts) => {
  let content = '=' .repeat(80) + '\n';
  content += `OPERATOR PROFILE: ${operator.FirstName} ${operator.LastName}\n`;
  content += '=' .repeat(80) + '\n';
  content += `Operator ID: ${operator.ID}\n`;
  content += `Division: ${operator.DivisionID}\n`;
  content += `Email: ${operator.Email || 'N/A'}\n`;
  content += `Current Status: ${currentStatus.Status}\n`;
  content += `Generated: ${new Date().toISOString()}\n`;
  content += '=' .repeat(80) + '\n\n';
  
  // Workflow Progress
  content += 'WORKFLOW PROGRESS\n';
  content += '-' .repeat(80) + '\n';
  const currentIndex = workflow.findIndex(st => 
    (st.ID || st.Id) === (currentStatus.ID || currentStatus.Id)
  );
  
  workflow.forEach((stage, idx) => {
    const marker = idx === currentIndex ? ' <-- CURRENT' : 
                   idx < currentIndex ? ' ✓' : '';
    content += `${idx + 1}. ${stage.Status}${marker}\n`;
  });
  content += '\n';
  
  // Next Stage Info
  if (nextStatus) {
    content += 'NEXT STAGE\n';
    content += '-' .repeat(80) + '\n';
    content += `Stage: ${nextStatus.Status}\n`;
    content += `Missing Certifications: ${gaps.missing.length}\n`;
    content += '\n';
    
    // Documents Needed
    content += 'DOCUMENTS NEEDED\n';
    content += '-' .repeat(80) + '\n';
    if (gaps.missing.length === 0) {
      content += 'All requirements met! Ready to advance.\n';
    } else {
      gaps.missing.forEach((cert, idx) => {
        content += `${idx + 1}. ${cert.Certification}\n`;
        if (cert.Description) {
          content += `   ${cert.Description}\n`;
        }
        content += '\n';
      });
    }
    content += '\n';
    
    // Documents Completed - Show ALL completed certs for this operator
    content += 'DOCUMENTS COMPLETED\n';
    content += '-' .repeat(80) + '\n';
    const operatorCompletedCerts = completedCerts[operator.ID.toUpperCase()] || {};
    const allCompletedCerts = Object.values(operatorCompletedCerts);
    
    if (allCompletedCerts.length === 0) {
      content += 'No completed documents yet.\n';
    } else {
      allCompletedCerts.forEach((completion, idx) => {
        // Find the cert type details
        const certType = certTypes.find(ct => 
          (ct.ID || ct.CertTypeID)?.toUpperCase() === completion.CertTypeID?.toUpperCase()
        );
        
        content += `${idx + 1}. ${certType ? certType.Certification : completion.CertTypeID}\n`;
        if (completion.DateApproved) {
          content += `   Date Approved: ${completion.DateApproved}\n`;
        }
        if (completion.ApprovalStatusID) {
          content += `   Approval Status: ${completion.ApprovalStatusID}\n`;
        }
        content += '\n';
      });
    }
  } else {
    content += 'NEXT STAGE\n';
    content += '-' .repeat(80) + '\n';
    content += 'Operator is at final workflow stage.\n\n';
  }
  
  // Write file
  const filename = `${operator.FirstName}_${operator.LastName}_${operator.ID}.txt`
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  fs.writeFileSync(path.join(profilesDir, filename), content, 'utf8');
};
