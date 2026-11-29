// Modifier une vente PUT
export const EditeVente = async (req, res) => {
  const { clientId, produitId, quantite, prixProduit, montantTotal } = req.body;

  const id = parseInt(req.params.id);
  const nouvelleQuantite = Number(quantite);
  const nouveauProduitId = Number(produitId);

  try {
    // Vérifier la vente et les produits dans une transaction
    const completeUpdate = await prisma.$transaction(async (tx) => {
      // 1. Récupérer l'ancienne vente
      const vente = await tx.vente.findUnique({
        where: { id },
      });

      if (!vente) {
        throw new Error("Vente introuvable");
      }

      // 2. Vérifier le client
      const client = await tx.client.findUnique({
        where: { id: Number(clientId) },
      });

      if (!client) {
        throw new Error("Client introuvable");
      }

      // 3. Récupérer l'ancien produit
      const ancienProduit = await tx.produit.findUnique({
        where: { id: vente.produitId },
      });

      // 4. Récupérer le nouveau produit
      const nouveauProduit = await tx.produit.findUnique({
        where: { id: nouveauProduitId },
      });

      if (!nouveauProduit) {
        throw new Error("Produit introuvable");
      }

      // Vérifier la quantité
      if (!Number.isInteger(nouvelleQuantite) || nouvelleQuantite <= 0) {
        throw new Error("La quantité doit être un entier positif");
      }

      // 5. Si le produit reste le même
      if (vente.produitId === nouveauProduitId) {
        const stockDisponible = nouveauProduit.quantiteStock + vente.quantite;

        if (stockDisponible < nouvelleQuantite) {
          throw new Error("Stock insuffisant");
        }
      // On met a jour le produit si la condition est remplie
        await tx.produit.update({
          where: { id: nouveauProduitId },
          data: {
            quantiteStock: stockDisponible - nouvelleQuantite,
          },
        });
      } else {
        // 6. Si le produit change, restituer l'ancien stock
        await tx.produit.update({
          where: { id: vente.produitId },
          data: {
            quantiteStock: {
              increment: vente.quantite,
            },
          },
        });

        // Vérifier le stock du nouveau produit
        if (nouveauProduit.quantiteStock < nouvelleQuantite) {
          throw new Error("Stock insuffisant pour ce nouveau produit");
        }
        // Retirer la nouvelle quantité du nouveau produit
        await tx.produit.update({
          where: { id: nouveauProduitId },
          data: {
            quantiteStock: {
              decrement: nouvelleQuantite,
            },
          },
        });
      }

      // 7. Modifier la vente
      const updateVente = await tx.vente.update({
        where: { id },
        data: {
          clientId: Number(clientId),
          produitId: nouveauProduitId,
          quantite: nouvelleQuantite,
          prixProduit: Number(prixProduit),
          montantTotal: Number(montantTotal),
        },
      });

      // 8. Récupérer la vente avec ses relations
      return await tx.vente.findUnique({
        where: { id: updateVente.id },
        include: {
          client: true,
          produit: true,
        },
      });
    });

    return res.status(200).json(completeUpdate);
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de la modification de la vente",
    });
  }
};
