import { NodeSpec, PlanStep, ConnectionSpec } from "./types";

export interface N8nConnection {
  node: string;
  type: string;
  index: number;
}

export class ConnectionsBuilder {
  buildConnections(nodes: NodeSpec[], plan: PlanStep[]): Record<string, any> {
    console.log('🔗 Building workflow connections...');
    
    const connections: Record<string, any> = {};
    
    try {
      // Build dependency map from plan
      const dependencyMap = this.buildDependencyMap(plan);
      
      // Create connections for each node
      for (const node of nodes) {
        const planStep = plan.find(step => step.id === node.id);
        if (!planStep) continue;
        
        const nodeConnections = this.buildNodeConnections(node, planStep, dependencyMap, nodes);
        if (nodeConnections) {
          connections[node.name] = nodeConnections;
        }
      }
      
      // Special handling for routing nodes (Switch)
      this.addSwitchConnections(connections, nodes, plan);
      
      console.log('✅ Connections built successfully');
      return connections;
    } catch (error: any) {
      console.error('Error building connections:', error);
      throw new Error(`Failed to build connections: ${error.message}`);
    }
  }

  private buildDependencyMap(plan: PlanStep[]): Map<string, string[]> {
    const dependencyMap = new Map<string, string[]>();
    
    for (const step of plan) {
      dependencyMap.set(step.id, step.dependencies);
    }
    
    return dependencyMap;
  }

  private buildNodeConnections(
    node: NodeSpec,
    planStep: PlanStep, 
    dependencyMap: Map<string, string[]>,
    allNodes: NodeSpec[]
  ): Record<string, N8nConnection[]> | null {
    const dependencies = dependencyMap.get(node.id) || [];
    if (dependencies.length === 0) {
      return null; // Trigger nodes typically have no incoming connections
    }

    const connections: Record<string, N8nConnection[]> = {};
    
    // Standard main input connection
    connections.main = [];
    
    for (let i = 0; i < dependencies.length; i++) {
      const depId = dependencies[i];
      const depNode = allNodes.find(n => n.id === depId);
      
      if (depNode) {
        connections.main.push({
          node: depNode.name,
          type: 'main',
          index: 0
        });
      }
    }
    
    // Special handling for specific node types
    if (this.isSwitchNode(node)) {
      // Switch nodes don't have main input in the same way
      return this.buildSwitchInputConnections(node, dependencies, allNodes);
    }
    
    return connections;
  }

  private buildSwitchInputConnections(
    switchNode: NodeSpec,
    dependencies: string[],
    allNodes: NodeSpec[]
  ): Record<string, N8nConnection[]> {
    const connections: Record<string, N8nConnection[]> = {
      main: []
    };

    if (dependencies.length > 0) {
      const depNode = allNodes.find(n => n.id === dependencies[0]);
      if (depNode) {
        connections.main.push({
          node: depNode.name,
          type: 'main', 
          index: 0
        });
      }
    }

    return connections;
  }

  private addSwitchConnections(
    connections: Record<string, any>,
    nodes: NodeSpec[],
    plan: PlanStep[]
  ) {
    // Find switch/router nodes
    const switchNodes = nodes.filter(node => this.isSwitchNode(node));
    
    for (const switchNode of switchNodes) {
      const switchStep = plan.find(step => step.id === switchNode.id);
      if (!switchStep) continue;
      
      // Find nodes that depend on this switch
      const dependentSteps = plan.filter(step => 
        step.dependencies.includes(switchNode.id)
      );
      
      // Create output connections for switch
      if (!connections[switchNode.name]) {
        connections[switchNode.name] = {};
      }
      
      connections[switchNode.name].main = this.buildSwitchOutputConnections(
        switchNode, 
        dependentSteps, 
        nodes
      );
    }
  }

  private buildSwitchOutputConnections(
    switchNode: NodeSpec,
    dependentSteps: PlanStep[],
    allNodes: NodeSpec[]
  ): N8nConnection[][] {
    const outputs: N8nConnection[][] = [];
    
    // Get the switch rules from parameters
    const rules = switchNode.parameters.rules || [];
    
    for (let i = 0; i < Math.max(rules.length, dependentSteps.length); i++) {
      const outputConnections: N8nConnection[] = [];
      
      if (i < dependentSteps.length) {
        const dependentStep = dependentSteps[i];
        const dependentNode = allNodes.find(n => n.id === dependentStep.id);
        
        if (dependentNode) {
          outputConnections.push({
            node: dependentNode.name,
            type: 'main',
            index: 0
          });
        }
      }
      
      outputs.push(outputConnections);
    }
    
    return outputs;
  }

  private isSwitchNode(node: NodeSpec): boolean {
    return node.type.includes('switch') || node.type.includes('if');
  }

  // Validate connections structure
  validateConnections(connections: Record<string, any>, nodes: NodeSpec[]): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];
    
    // Check that all referenced nodes exist
    for (const [nodeName, nodeConnections] of Object.entries(connections)) {
      if (!nodes.find(n => n.name === nodeName)) {
        errors.push(`Connection references non-existent node: ${nodeName}`);
        continue;
      }
      
      if (nodeConnections.main) {
        for (const connectionGroup of nodeConnections.main) {
          if (Array.isArray(connectionGroup)) {
            // Switch node output format
            for (const connection of connectionGroup) {
              if (!nodes.find(n => n.name === connection.node)) {
                errors.push(`Connection references non-existent target node: ${connection.node}`);
              }
            }
          } else {
            // Regular connection format
            if (!nodes.find(n => n.name === connectionGroup.node)) {
              errors.push(`Connection references non-existent target node: ${connectionGroup.node}`);
            }
          }
        }
      }
    }
    
    // Check that there's at least one trigger node
    const hasTrigger = nodes.some(node => this.isTriggerNode(node));
    if (!hasTrigger) {
      errors.push('Workflow must have at least one trigger node');
    }
    
    // Check for orphaned nodes (except triggers)
    const nonTriggerNodes = nodes.filter(node => !this.isTriggerNode(node));
    for (const node of nonTriggerNodes) {
      const hasIncomingConnection = this.hasIncomingConnection(node, connections);
      if (!hasIncomingConnection) {
        errors.push(`Node ${node.name} has no incoming connections`);
      }
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }

  private isTriggerNode(node: NodeSpec): boolean {
    const triggerTypes = ['webhook', 'trigger', 'manual', 'cron', 'telegram'];
    return triggerTypes.some(type => 
      node.type.toLowerCase().includes(type) || 
      node.name.toLowerCase().includes(type)
    );
  }

  private hasIncomingConnection(node: NodeSpec, connections: Record<string, any>): boolean {
    // Check if any other node connects to this node
    for (const [_, nodeConnections] of Object.entries(connections)) {
      if (nodeConnections.main) {
        for (const connectionGroup of nodeConnections.main) {
          if (Array.isArray(connectionGroup)) {
            // Switch node output format
            for (const connection of connectionGroup) {
              if (connection.node === node.name) {
                return true;
              }
            }
          } else if (connectionGroup.node === node.name) {
            return true;
          }
        }
      }
    }
    return false;
  }

  // Helper method to create a simple linear connection flow
  createLinearFlow(nodes: NodeSpec[]): Record<string, any> {
    const connections: Record<string, any> = {};
    
    for (let i = 1; i < nodes.length; i++) {
      const currentNode = nodes[i];
      const previousNode = nodes[i - 1];
      
      connections[currentNode.name] = {
        main: [{
          node: previousNode.name,
          type: 'main',
          index: 0
        }]
      };
    }
    
    return connections;
  }

  // Helper method for debugging connections
  debugConnections(connections: Record<string, any>): void {
    console.log('🔍 Connection Debug:');
    for (const [nodeName, nodeConnections] of Object.entries(connections)) {
      console.log(`  ${nodeName}:`);
      if (nodeConnections.main) {
        nodeConnections.main.forEach((conn: any, index: number) => {
          if (Array.isArray(conn)) {
            console.log(`    Output ${index}: [${conn.map((c: any) => c.node).join(', ')}]`);
          } else {
            console.log(`    Input: ${conn.node}`);
          }
        });
      }
    }
  }
}