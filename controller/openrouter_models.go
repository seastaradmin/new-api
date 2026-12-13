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
		if m.ImplicitRead != "" {
			prices = append(prices, gin.H{"type": "cached_prompt", "unit": "token", "cost_usd": m.ImplicitRead, "implicit": true})
		}
		if m.Write != "" {
			prices = append(prices, gin.H{"type": "cache_write", "unit": "token", "cost_usd": m.Write})
		}
		if m.WriteHour != "" {
			prices = append(prices, gin.H{"type": "cache_write", "unit": "token", "cost_usd": m.WriteHour, "ttl_seconds": 3600})
		}
		output := []gin.H{{"type": "completion", "unit": "token", "cost_usd": m.Completion}}
		if peak := m.WeekdayPeak; peak != nil {
			// Shanghai weekdays 09:00-12:00 and 14:00-18:00, expressed in UTC.
			for _, window := range [][2]int{{100, 400}, {600, 1000}} {
				price := func(kind, amount string) gin.H {
					return gin.H{"type": kind, "unit": "token", "cost_usd": amount, "utc_start": window[0], "utc_end": window[1],
						"utc_days": []string{"monday", "tuesday", "wednesday", "thursday", "friday"}}
				}
				prices = append(prices, price("prompt", peak.Prompt))
				if peak.Cached != "" {
					prices = append(prices, price("cached_prompt", peak.Cached))
				}
				output = append(output, price("completion", peak.Completion))
			}
		}
		entry := gin.H{
			"schema_version": "2.4", "id": m.ID, "name": m.ID, "created": m.Created, "description": m.ID,
			"input_modalities": []gin.H{{
				"type": "text", "supported_inputs": gin.H{"max_context_length": gin.H{"value": m.Context, "unit": "token"}},
				"pricing": prices,
			}},
			"output_modalities": []gin.H{{
				"type": "text", "max_length": gin.H{"value": m.Output, "unit": "token"}, "streaming": true,
				"pricing": output,
			}},
		}
		if m.Country != "" {
			entry["datacenters"] = []gin.H{{"country_code": m.Country}}
		}
		if m.HuggingFaceID != "" {
			entry["hugging_face_id"] = m.HuggingFaceID
		}
		data = append(data, entry)
	}

	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"data": data})
}
