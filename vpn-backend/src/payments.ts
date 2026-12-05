export interface ChargeRequest { ref: string; amount: number; currency: string; phone?: string }
export interface PaymentProvider {
  name: string;
  /** Lance le paiement chez l'agrégateur ; le résultat arrive ensuite par webhook. */
  charge(r: ChargeRequest): Promise<{ instructions: string }>;
}

/** Fournisseur de démonstration : aucune somme n'est prélevée. Remplacer par un adaptateur réel
 *  (Campay, CinetPay…) qui appelle l'API de l'agrégateur dans charge() et signe son webhook. */
export class ManualProvider implements PaymentProvider {
  name = 'manuel';
  async charge(r: ChargeRequest) {
    return { instructions: `Paiement ${r.ref} de ${r.amount} ${r.currency} en attente de confirmation.` };
  }
}
