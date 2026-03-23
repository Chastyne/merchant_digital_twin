import React, { useEffect, useRef, useState } from 'react';
import './BPMNFlow.css';

function BPMNFlow({ events }) {
  const [merchantFlows, setMerchantFlows] = useState([]);
  const [viewMode, setViewMode] = useState('all');
  const [selectedMerchant, setSelectedMerchant] = useState(null);

  useEffect(() => {
    if (events && events.length > 0) {
      const merchantMap = {};
      
      events.forEach(event => {
        const merchantId = event.merchantId || event.merchant_id || event.merchant || event.agentId;
        if (merchantId) {
          if (!merchantMap[merchantId]) {
            merchantMap[merchantId] = [];
          }
          merchantMap[merchantId].push(event);
        }
      });

      const flows = Object.entries(merchantMap).map(([merchantId, merchantEvents]) => {
        return {
          merchantId,
          events: merchantEvents.sort((a, b) => 
            new Date(a.timestamp) - new Date(b.timestamp)
          ),
          flow: buildFlowFromEvents(merchantEvents)
        };
      });

      setMerchantFlows(flows.sort((a, b) => a.merchantId.localeCompare(b.merchantId)));
      
      if (flows.length > 0 && !selectedMerchant) {
        setSelectedMerchant(flows[0].merchantId);
      }
    }
  }, [events, selectedMerchant]);

  const buildFlowFromEvents = (eventList) => {
    if (!eventList || eventList.length === 0) {
      return { nodes: [], connections: [] };
    }

    const nodes = [];
    const connections = [];
    let prevNodeId = null;

    eventList.forEach((event, index) => {
      const nodeId = `node_${index}`;
      const eventType = event.event || event.eventType || event.type || 'EVENT';
      const nodeType = determineNodeType(eventType);
      
      nodes.push({
        id: nodeId,
        type: nodeType,
        label: formatNodeLabel(event),
        status: getNodeStatus(eventType),
        timestamp: event.timestamp,
        details: event
      });

      if (prevNodeId) {
        connections.push({
          from: prevNodeId,
          to: nodeId,
          label: getConnectionLabel(event)
        });
      }

      prevNodeId = nodeId;
    });

    return { nodes, connections };
  };

  const determineNodeType = (eventType) => {
    if (!eventType) return 'task';
    const type = String(eventType).toUpperCase();
    
    if (type.includes('START') || type.includes('SIMULATION_START')) return 'start';
    if (type.includes('COMPLETE') || type.includes('SUCCESS') || type.includes('SUMMARY')) return 'end';
    if (type.includes('FAILED') || type.includes('ERROR')) return 'error';
    if (type.includes('FIELD') || type.includes('UPLOAD') || type.includes('DOCUMENT')) return 'task';
    if (type.includes('VALIDATION') || type.includes('RETRY')) return 'gateway';
    
    return 'task';
  };

  const formatNodeLabel = (event) => {
    const type = event.event || event.eventType || event.type || 'Event';
    return String(type)
      .replace(/_/g, ' ')
      .toLowerCase()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
      .replace('Simulation ', '')
      .replace('Onboarding ', '');
  };

  const getNodeStatus = (type) => {
    if (!type) return 'active';
    const t = String(type).toUpperCase();
    
    if (t.includes('COMPLETE') || t.includes('SUCCESS')) return 'success';
    if (t.includes('FAILED') || t.includes('ERROR')) return 'error';
    if (t.includes('RETRY') || t.includes('VALIDATION') || t.includes('CONFUSION')) return 'warning';
    
    return 'active';
  };

  const getConnectionLabel = (event) => {
    if (event.latency) return `${event.latency}ms`;
    if (event.attempt || event.retryCount) return `#${event.attempt || event.retryCount}`;
    return '';
  };

  const getStatusIcon = (flow) => {
    const lastNode = flow.nodes[flow.nodes.length - 1];
    if (!lastNode) return '⚪';
    
    switch (lastNode.status) {
      case 'success': return '✅';
      case 'error': return '❌';
      case 'warning': return '⚠️';
      default: return '🔵';
    }
  };

  if (!merchantFlows || merchantFlows.length === 0) {
    return (
      <div className="bpmn-container">
        <div className="bpmn-header-fixed">
          <div className="bpmn-header">
            <h3>Merchant Process Flows</h3>
          </div>
        </div>
        <div className="bpmn-content-scrollable">
          <div className="bpmn-empty">
            <div className="bpmn-empty-icon">📊</div>
            <p>No flow data available</p>
            <p className="bpmn-empty-hint">Run a simulation to see merchant process flows</p>
          </div>
        </div>
      </div>
    );
  }

  const MerchantCanvasFlow = ({ merchantId, flow }) => {
    const canvasRef = useRef(null);
    const containerRef = useRef(null);

    useEffect(() => {
      if (flow && canvasRef.current && containerRef.current) {
        renderFlow(flow);
      }
    }, [flow]);

    const renderFlow = (flowData) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      
      if (!canvas || !flowData || !container) return;

      const dpr = window.devicePixelRatio || 1;
      
      const nodeWidth = 140;
      const nodeHeight = 70;
      const horizontalSpacing = 170;
      const requiredWidth = Math.max(800, flowData.nodes.length * horizontalSpacing + 100);
      
      canvas.width = requiredWidth * dpr;
      canvas.height = 200 * dpr;
      canvas.style.width = requiredWidth + 'px';
      canvas.style.height = '200px';

      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, requiredWidth, 200);

      const startY = 100 - nodeHeight / 2;
      let currentX = 40;

      flowData.nodes.forEach((node, index) => {
        const x = currentX;
        const y = startY;

        drawNode(ctx, node, x, y, nodeWidth, nodeHeight);

        if (index < flowData.connections.length) {
          const nextX = currentX + horizontalSpacing;
          drawConnection(
            ctx, 
            x + nodeWidth, 
            y + nodeHeight / 2, 
            nextX, 
            y + nodeHeight / 2, 
            flowData.connections[index].label
          );
        }

        currentX += horizontalSpacing;
      });
    };

    const drawNode = (ctx, node, x, y, width, height) => {
      ctx.save();

      const colors = {
        success: { bg: '#d1fae5', border: '#10b981', text: '#065f46' },
        error: { bg: '#fee2e2', border: '#ef4444', text: '#991b1b' },
        warning: { bg: '#fef3c7', border: '#f59e0b', text: '#92400e' },
        active: { bg: '#e0e7ff', border: '#6366f1', text: '#3730a3' }
      };

      const color = colors[node.status] || colors.active;

      if (node.type === 'start' || node.type === 'end') {
        const radiusX = width / 2;
        const radiusY = height / 2;
        ctx.beginPath();
        ctx.ellipse(x + radiusX, y + radiusY, radiusX, radiusY, 0, 0, Math.PI * 2);
        ctx.fillStyle = color.bg;
        ctx.fill();
        ctx.strokeStyle = color.border;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (node.type === 'gateway') {
        ctx.beginPath();
        ctx.moveTo(x + width / 2, y);
        ctx.lineTo(x + width, y + height / 2);
        ctx.lineTo(x + width / 2, y + height);
        ctx.lineTo(x, y + height / 2);
        ctx.closePath();
        ctx.fillStyle = color.bg;
        ctx.fill();
        ctx.strokeStyle = color.border;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        ctx.fillStyle = color.bg;
        ctx.strokeStyle = color.border;
        ctx.lineWidth = 3;
        
        const radius = 10;
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + width - radius, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        ctx.lineTo(x + width, y + height - radius);
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        ctx.lineTo(x + radius, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
        
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = color.text;
      ctx.font = 'bold 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      
      const words = node.label.split(' ');
      const maxWidth = width - 16;
      
      if (words.length > 2) {
        const line1 = words.slice(0, 2).join(' ');
        const line2 = words.slice(2).join(' ');
        ctx.fillText(line1, x + width / 2, y + height / 2 - 7, maxWidth);
        ctx.font = 'bold 10px Inter, system-ui, sans-serif';
        ctx.fillText(line2, x + width / 2, y + height / 2 + 7, maxWidth);
      } else {
        ctx.fillText(node.label, x + width / 2, y + height / 2, maxWidth);
      }

      ctx.restore();
    };

    const drawConnection = (ctx, x1, y1, x2, y2, label) => {
      ctx.save();
      
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      
      ctx.setLineDash([]);

      const arrowSize = 8;
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - arrowSize, y2 - arrowSize / 2);
      ctx.lineTo(x2 - arrowSize, y2 + arrowSize / 2);
      ctx.closePath();
      ctx.fill();

      if (label) {
        ctx.fillStyle = '#64748b';
        ctx.font = '10px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, (x1 + x2) / 2, y1 - 12);
      }

      ctx.restore();
    };

    return (
      <div className="merchant-flow-card">
        <div className="merchant-flow-header">
          <div className="merchant-flow-title">
            <span className="merchant-status-icon">{getStatusIcon(flow)}</span>
            <span className="merchant-id">Merchant #{merchantId}</span>
          </div>
          <span className="merchant-step-count">{flow.nodes.length} steps</span>
        </div>
        
        <div ref={containerRef} className="bpmn-canvas-wrapper">
          <canvas ref={canvasRef} className="bpmn-canvas" />
        </div>
      </div>
    );
  };

  return (
    <div className="bpmn-container">
      <div className="bpmn-header-fixed">
        <div className="bpmn-header">
          <h3>Merchant Process Flows</h3>
          
          <div className="bpmn-controls">
            <div className="bpmn-view-toggle">
              <button 
                className={`bpmn-view-btn ${viewMode === 'all' ? 'active' : ''}`}
                onClick={() => setViewMode('all')}
              >
                <span>📊</span>
                <span>All ({merchantFlows.length})</span>
              </button>
              <button 
                className={`bpmn-view-btn ${viewMode === 'single' ? 'active' : ''}`}
                onClick={() => setViewMode('single')}
              >
                <span>🎯</span>
                <span>Single</span>
              </button>
            </div>
            
            {viewMode === 'single' && (
              <select 
                className="bpmn-merchant-select"
                value={selectedMerchant || merchantFlows[0]?.merchantId}
                onChange={(e) => setSelectedMerchant(e.target.value)}
              >
                {merchantFlows.map(mf => (
                  <option key={mf.merchantId} value={mf.merchantId}>
                    Merchant #{mf.merchantId}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      <div className="bpmn-content-scrollable">
        <div className="merchant-flows-container">
          {viewMode === 'all' ? (
            merchantFlows.map(mf => (
              <MerchantCanvasFlow 
                key={mf.merchantId} 
                merchantId={mf.merchantId} 
                flow={mf.flow} 
              />
            ))
          ) : (
            merchantFlows
              .filter(mf => mf.merchantId === (selectedMerchant || merchantFlows[0]?.merchantId))
              .map(mf => (
                <MerchantCanvasFlow 
                  key={mf.merchantId} 
                  merchantId={mf.merchantId} 
                  flow={mf.flow} 
                />
              ))
          )}
        </div>
        
        <div className="bpmn-legend">
          <div className="bpmn-legend-item">
            <span className="bpmn-legend-dot success"></span>
            <span>Success</span>
          </div>
          <div className="bpmn-legend-item">
            <span className="bpmn-legend-dot error"></span>
            <span>Error</span>
          </div>
          <div className="bpmn-legend-item">
            <span className="bpmn-legend-dot warning"></span>
            <span>Warning</span>
          </div>
          <div className="bpmn-legend-item">
            <span className="bpmn-legend-dot active"></span>
            <span>Active</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BPMNFlow;
