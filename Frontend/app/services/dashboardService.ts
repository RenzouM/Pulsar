const API_BASE_URL = "http://localhost:5000/api";

export const dashboardService = {
  /**
   * Obtiene los datos iniciales del dashboard (integraciones, redes, posiciones guardadas)
   */
  async getDashboardData(address: string) {
    const response = await fetch(
      `${API_BASE_URL}/dashboard-data?address=${address}`,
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
   * Crea o actualiza un guardián (estrategia de protección)
   */
  async addGuardian(guardianData: any) {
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
   * Elimina un guardián del sistema
   */
  async removeGuardian(
    guardianId: string,
    payload: { walletAddress: string; signature: string; message: string },
  ) {
    const response = await fetch(`${API_BASE_URL}/guardians/${guardianId}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Error removing guardian");
    }
    return response.json();
  },
};
