const API_BASE_URL = "/api";

export const dashboardService = {
  /**
   * Obtiene los datos iniciales del dashboard (integraciones, redes, posiciones guardadas)
   */
  async getDashboardData(address: string) {
    const response = await fetch(
      `${API_BASE_URL}/dashboard-data?address=${address}`,
      { cache: "no-store" }
    );
    if (!response.ok) {
      throw new Error("Error fetching dashboard data");
    }
    return response.json();
  },

  /**
   * Obtiene la posición real en vivo de cualquier protocolo soportado
   */
  async getLivePosition(address: string, protocol: string) {
    const response = await fetch(
      `${API_BASE_URL}/live-position?address=${address}&protocol=${protocol}`,
    );
    if (!response.ok) {
      throw new Error(`Error fetching live position for ${protocol}`);
    }
    return response.json();
  },

  /**
   * Crea un guardián en el hub (biblioteca de configuraciones)
   */
  async addGuardian(guardianData: {
    address: string;
    guardian: {
      mode: "manual" | "automatic";
      strategyId: string;
      healthFactorTrigger: number;
    };
    signature: string;
    message: string;
  }) {
    const response = await fetch(`${API_BASE_URL}/guardians`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(guardianData),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Error adding guardian");
    }
    return response.json();
  },

  /**
   * Actualiza un guardián en el hub
   */
  async updateGuardian(guardianData: {
    address: string;
    guardianId: string;
    guardian: {
      mode?: "manual" | "automatic";
      strategyId?: string;
      healthFactorTrigger?: number;
    };
    signature: string;
    message: string;
  }) {
    const response = await fetch(`${API_BASE_URL}/guardians`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(guardianData),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Error updating guardian");
    }
    return response.json();
  },

  /**
   * Elimina un guardián del hub
   */
  async removeGuardian(
    guardianId: string,
    walletAddress: string,
    signature: string,
    message: string,
  ) {
    const url = `${API_BASE_URL}/guardians?address=${walletAddress}&guardianId=${guardianId}`;

    const response = await fetch(url, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ signature, message }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Error removing guardian");
    }
    return response.json();
  },

  /**
   * Asigna un guardián del hub a una posición específica
   */
  async assignGuardianToPosition(params: {
    address: string;
    guardianId: string;
    protocol: string;
    chainId: string;
    mode: "MANUAL" | "AUTOMATIC";
    signature: string;
    message: string;
  }) {
    const response = await fetch(`${API_BASE_URL}/guardians/assign`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(params),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Error assigning guardian to position");
    }
    return response.json();
  },

/**
 * Desasigna un guardián de una posición (pero lo deja en el hub)
 */
async unassignGuardianFromPosition(
  guardianId: string,
  walletAddress: string,
  protocol: string,
  chainId: string,
  signature: string,
  message: string,
) {
  const url = `${API_BASE_URL}/guardians/${guardianId}?address=${walletAddress}&protocol=${protocol}&chainId=${chainId}`;

  const response = await fetch(url, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ signature, message }),
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Error unassigning guardian");
  }
  return response.json();
},

/**
 * Obtiene las preferencias de notificación de una wallet
 */
async getNotificationPreferences(walletAddress: string) {
  const response = await fetch(
    `${API_BASE_URL}/notifications/preferences/${walletAddress}`,
  );
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Error fetching notification preferences");
  }
  return response.json();
},

/**
 * Guarda las preferencias de notificación de una wallet
 * Requiere firma del wallet para autorizar cambios
 */
async saveNotificationPreferences(params: {
  walletAddress: string;
  signature: string;
  message: string;
  telegram_chat_id?: string;
  notify_on_threshold?: boolean;
  notify_on_execution?: boolean;
  notify_on_position_change?: boolean;
  extra_alerts_enabled?: boolean;
  min_frequency?: number;
}) {
  const response = await fetch(
    `${API_BASE_URL}/notifications/preferences/${params.walletAddress}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(params),
    },
  );
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Error saving notification preferences");
  }
  return response.json();
},

/**
 * Obtiene las reglas de notificación de una wallet
 */
async getNotificationRules(walletAddress: string) {
  const response = await fetch(
    `${API_BASE_URL}/notifications/rules/${walletAddress}`,
  );
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Error fetching notification rules");
  }
  return response.json();
},

/**
 * Guarda las reglas de notificación de una wallet
 */
async saveNotificationRules(params: {
  walletAddress: string;
  signature: string;
  message: string;
  rules: Array<{ category: string; enabled: boolean }>;
}) {
  const response = await fetch(
    `${API_BASE_URL}/notifications/rules/${params.walletAddress}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(params),
    },
  );
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Error saving notification rules");
  }
  return response.json();
},

  /**
   * Envía una notificación de prueba al bot de telegram
   */
  async testNotification(walletAddress: string) {
    const response = await fetch(`${API_BASE_URL}/notifications/test`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ walletAddress }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Error sending test notification");
    }
    return response.json();
  },
};
