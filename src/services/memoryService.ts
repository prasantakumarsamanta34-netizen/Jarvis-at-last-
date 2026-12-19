export const MEMORY_KEY = 'jarvis_long_term_memory';

export interface MemoryEntry {
  timestamp: string;
  fact: string;
  topic?: string;
}

export const memoryService = {
  saveMemory: (fact: string, topic?: string): string => {
    try {
      const existing = localStorage.getItem(MEMORY_KEY);
      const memories: MemoryEntry[] = existing ? JSON.parse(existing) : [];
      memories.push({ timestamp: new Date().toISOString(), fact, topic });
      localStorage.setItem(MEMORY_KEY, JSON.stringify(memories));
      return 'Memory stored successfully.';
    } catch (e) {
      console.error('Failed to save memory', e);
      return 'Failed to store memory.';
    }
  },

  recallMemory: (query: string): string => {
    try {
      const existing = localStorage.getItem(MEMORY_KEY);
      if (!existing) return 'No memories found.';

      const memories: MemoryEntry[] = JSON.parse(existing);
      if (memories.length === 0) return 'No memories found.';

      if (query.toLowerCase() === 'all') {
        return JSON.stringify(memories);
      }

      const filtered = memories.filter(
        (m) =>
          m.fact.toLowerCase().includes(query.toLowerCase()) ||
          (m.topic && m.topic.toLowerCase().includes(query.toLowerCase()))
      );

      if (filtered.length === 0) return `No memories found matching '${query}'.`;
      return JSON.stringify(filtered);
    } catch (e) {
      console.error('Failed to recall memory', e);
      return 'Failed to recall memory.';
    }
  },

  forgetMemory: (keyword: string): string => {
    try {
      const existing = localStorage.getItem(MEMORY_KEY);
      if (!existing) return 'Memory is already empty.';

      const memories: MemoryEntry[] = JSON.parse(existing);
      const initialLength = memories.length;

      const filtered = memories.filter(
        (m) =>
          !m.fact.toLowerCase().includes(keyword.toLowerCase()) &&
          !(m.topic && m.topic.toLowerCase().includes(keyword.toLowerCase()))
      );

      if (filtered.length === initialLength) {
        return `No memory found matching '${keyword}' to delete.`;
      }

      localStorage.setItem(MEMORY_KEY, JSON.stringify(filtered));
      return `Memory matching '${keyword}' deleted.`;
    } catch (e) {
      console.error('Failed to forget memory', e);
      return 'Failed to delete memory.';
    }
  },
};
