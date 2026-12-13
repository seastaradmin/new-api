package controller

import (
	"net/http"

	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

func OpenRouterModels(c *gin.Context) {
	offers := service.CurrentOpenRouterCatalog().Offers()
	data := make([]gin.H, 0, len(offers))
	for _, m := range offers {
		prices := []gin.H{{"type": "prompt", "unit": "token", "cost_usd": m.Prompt}}
		if m.Cached != "" {
			prices = append(prices, gin.H{"type": "cached_prompt", "unit": "token", "cost_usd": m.Cached})
		}
		entry := gin.H{
			"schema_version": "2.4", "id": m.ID, "name": m.ID, "created": m.Created, "description": m.ID,
			"input_modalities": []gin.H{{
				"type": "text", "supported_inputs": gin.H{"max_context_length": gin.H{"value": m.Context, "unit": "token"}},
				"pricing": prices,
			}},
			"output_modalities": []gin.H{{
				"type": "text", "max_length": gin.H{"value": m.Output, "unit": "token"}, "streaming": true,
				"pricing": []gin.H{{"type": "completion", "unit": "token", "cost_usd": m.Completion}},
			}},
			"datacenters": []gin.H{{"country_code": m.Country}},
		}
		if m.HuggingFaceID != "" {
			entry["hugging_face_id"] = m.HuggingFaceID
		}
		data = append(data, entry)
	}

	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"data": data})
}
